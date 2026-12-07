import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createAdapter } from '@socket.io/mongo-adapter';
import { createSharedRealtimeStore } from './lib/shared-realtime-store.js';
import { installSharedGames } from './lib/shared-games.js';
import { installSharedConversations } from './lib/shared-conversations.js';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import 'dotenv/config';
import mongoose from 'mongoose';
import { createDatabaseReadiness } from './lib/database-readiness.js';
import { Server } from 'socket.io';
import { createGmailMailer } from './lib/email-delivery.js';
import { createCoinWallet } from './lib/coin-wallet.js';
import { MAX_SIGN_REQUEST_BYTES, normalizeSignContribution, normalizeCaptureSample, reviewerEmails } from './lib/sign-contributions.js';
import { storeSample, readStoredSample } from './lib/signs/storage.js';
import { installConversationRooms } from './lib/conversation-rooms.js';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { beats, cleanName, cleanStake, fingerNames, isCashStake, isValidGame, isValidMove } from './lib/game-rules.js';

const PORT = Number(process.env.PORT || 3031);
const standalone=Boolean(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href);
const sharedMode=!standalone||process.env.REALTIME_MODE==='mongo'||process.env.VERCEL==='1';
const ORIGIN=process.env.APP_ORIGIN||(process.env.VERCEL_PROJECT_PRODUCTION_URL?`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`:process.env.VERCEL_URL?`https://${process.env.VERCEL_URL}`:'http://localhost:3000');
const allowedOrigins=new Set([ORIGIN,...(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_URL?[`https://${process.env.VERCEL_URL}`]:[])]);
const requestIp=req=>String(process.env.VERCEL==='1'?req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown':req.socket?.remoteAddress||'unknown').split(',')[0].trim();
let sharedStore,sharedGames,bootstrapPromise,realtimePromise,sharedTimer;
const ensureDatabaseReady=createDatabaseReadiness(mongoose.connection);

const MAX_PLAYERS = 4;
const MAX_ROOMS = 5000;
const ROUND_MS = 20_000;
const rooms = new Map();
const otpRates = new Map();
const mailer = createGmailMailer();
const isPlaceholder = value => !value || /placeholder|your[-_ ]|replace[-_ ]|change[-_ ]me/i.test(value);
const hasAuthSecret = () => Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32 && !isPlaceholder(process.env.AUTH_SECRET));
const sessionCookie = (token, maxAge) => {
  const attributes = process.env.NODE_ENV==='production' ? (process.env.VERCEL==='1'?'SameSite=Lax; Secure':'SameSite=None; Secure') : 'SameSite=Lax';
  return `hand_session=${encodeURIComponent(token)}; HttpOnly; ${attributes}; Path=/; Max-Age=${maxAge}`;
};

const accountSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  displayName: { type: String, required: true, maxlength: 18 },
  coins: { type: Number, default: 0, min: 0 },
  dailyGrantDay: { type: String },
  wins: { type: Number, default: 0, min: 0 },
  losses: { type: Number, default: 0, min: 0 },
  rating: { type: Number, default: 1000, min: 0 },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });
accountSchema.index({rating:-1,wins:-1,_id:1},{name:'leaderboard_rank_v1'});
const Account = mongoose.models.Account || mongoose.model('Account', accountSchema);
const isSignReviewer = email => reviewerEmails(process.env.MSL_REVIEWER_EMAILS).has(email.toLowerCase());
const accountDetails = account => ({ id: String(account._id), email: account.email, name: account.displayName, coins: account.coins, wins: account.wins, losses: account.losses, rating: account.rating, signReviewer: isSignReviewer(account.email) });
const sessionSchema = new mongoose.Schema({ accountId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true }, tokenHash: { type: String, required: true, unique: true }, expiresAt: { type: Date, required: true, expires: 0 } }, { versionKey: false });
const AccountSession = mongoose.models.AccountSession || mongoose.model('AccountSession', sessionSchema);
const otpSchema = new mongoose.Schema({ email: { type: String, required: true, unique: true, index: true }, codeHash: { type: String, required: true }, name: { type: String, maxlength: 18 }, attempts: { type: Number, default: 0 }, expiresAt: { type: Date, required: true, expires: 0 } }, { versionKey: false });
const EmailCode = mongoose.models.EmailCode || mongoose.model('EmailCode', otpSchema);
const signContributionSchema = new mongoose.Schema({
  meaning: { type: String, required: true, maxlength: 80 },
  gloss: { type: String, maxlength: 100 },
  source: { type: String, maxlength: 300 },
  samples: { type: mongoose.Schema.Types.Mixed, required: true },
  contributorId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  contributorName: { type: String, required: true, maxlength: 18 },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'private'], default: 'pending', index: true },
  reviewerId: mongoose.Schema.Types.ObjectId,
  reviewedAt: Date,
  reviewNote: { type: String, maxlength: 2000 },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });
signContributionSchema.index({contributorId:1,status:1,_id:-1},{name:'owner_sign_page_v1'});
signContributionSchema.index({status:1,_id:-1},{name:'status_sign_page_v1'});
const SignContribution = mongoose.models.SignContribution || mongoose.model('SignContribution', signContributionSchema);
const publicSignSamples = samples => Promise.all(samples.map(readStoredSample));
async function signPage(req,filter,fields){
  const cursor=new URL(req.url,'http://localhost').searchParams.get('cursor');
  if(cursor&&!/^[a-f\d]{24}$/i.test(cursor))throw Object.assign(new Error('Invalid cursor.'),{statusCode:400});
  const query={...filter,...(cursor?{_id:{$lt:new mongoose.Types.ObjectId(cursor)}}:{})};
  const stream=SignContribution.find(query).sort({_id:-1}).limit(50).batchSize(2).select(fields).lean().cursor();
  const items=[];let bytes=128,more=false;
  for await(const sign of stream){
    const value={...sign,samples:await publicSignSamples(sign.samples)},size=Buffer.byteLength(JSON.stringify(value));
    if(items.length&&bytes+size>3*1024*1024){more=true;break;}
    items.push(value);bytes+=size;
  }
  return {items,nextCursor:(more||items.length===50)&&items.length?String(items.at(-1)._id):null};
}

const matchSchema = new mongoose.Schema({
  matchKey: {type:String,index:{unique:true,sparse:true}},
  roomCode: { type: String, required: true, index: true },
  game: { type: String, enum: ['rps', 'huruudah', 'count', 'guess'], required: true },
  bestOf: { type: Number, enum: [1, 3, 5], default: 1 },
  stake: { type: String, maxlength: 120 },
  coinBet: Number, potId: String,
  players: [{ name: String, accountId: mongoose.Schema.Types.ObjectId, result: String }],
  rounds: [{ moves: [{ player: String, move: String }], outcome: String }],
  winnerName: String,
  completedAt: { type: Date, default: Date.now }
}, { versionKey: false });
const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);

const CoinPot = mongoose.model('CoinPot', new mongoose.Schema({
  _id: String, runtime: String, roomKey: String, state: { type: String, enum: ['held', 'settled', 'refunded'] },
  winnerId: mongoose.Schema.Types.ObjectId, settledAt: Date,
  amount: Number, accounts: [mongoose.Schema.Types.ObjectId], createdAt: { type: Date, default: Date.now }
}, { versionKey: false }));
let walletReady = false;
const { grantDaily, settlePot, reservePot } = createCoinWallet({ Account, CoinPot, connection: mongoose.connection, isConnected: player => sharedMode?Boolean(player.socketId):Boolean(player.socketId && io.sockets.sockets.get(player.socketId)?.connected) });

const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(body)); };
const gzipAsync=promisify(gzip);
const signJson=async(req,res,body)=>{
  const acceptsGzip=(req.headers['accept-encoding']||'').split(',').some(part=>{
    const [encoding,...parameters]=part.trim().split(';');
    const quality=parameters.find(p=>p.trim().startsWith('q='));
    return encoding==='gzip'&&(!quality||Number(quality.trim().slice(2))>0);
  });
  res.setHeader('vary',req.headers.origin?'Origin, Accept-Encoding':'Accept-Encoding');
  if(!acceptsGzip)return json(res,200,body);
  const raw=Buffer.from(JSON.stringify(body));
  if(raw.length<1024)return json(res,200,body);
  const compressed=await gzipAsync(raw,{level:1});
  if(compressed.length>=raw.length)return json(res,200,body);
  res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','content-encoding':'gzip'});res.end(compressed);
};
const digest = value => {
  if (!hasAuthSecret()) throw new Error('AUTH_SECRET is missing, too short, or still a placeholder.');
  return createHmac('sha256', process.env.AUTH_SECRET).update(value).digest('hex');
};
const sessionFrom = req => {
  const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('hand_session='));
  try { return cookie ? decodeURIComponent(cookie.slice(13)) : ''; }
  catch { return ''; }
};
async function readBody(req, maxBytes = 8192) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > maxBytes) throw Object.assign(new Error('Request too large.'), { statusCode: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { statusCode: 400 });
  }
}
export async function handleApi(req, res) {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return json(res, 403, { error: 'Origin rejected.' });
  if (origin) { res.setHeader('access-control-allow-origin', origin); res.setHeader('access-control-allow-credentials', 'true'); res.setHeader('vary', 'Origin'); }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': origin || ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  const path = new URL(req.url, 'http://localhost').pathname;
  // A guest has no session to resolve; do not wake Atlas just to return 401.
  if(path==='/api/auth/me'&&req.method==='GET'&&!sessionFrom(req))return json(res,401,{account:null});
  if(req.method==='GET'&&new URL(req.url,'http://localhost').pathname.replace(/\/+$/,'')==='/api/realtime/health'){
    try{if(sharedMode)await ensureRealtime();return json(res,200,{ok:true,database:mongoose.connection.readyState===1?'connected':'offline',realtime:sharedMode?'shared':'standalone'});}
    catch{return json(res,503,{ok:false,error:'Тоглоомын сервер түр бэлэн биш байна. Дахин оролдоно уу.',code:'REALTIME_UNAVAILABLE'});}
  }
  if(sharedMode){try{await ensureBackend();}catch(error){
    console.error('Account database readiness failed.',{name:error.name,code:error.codeName||error.code||'unavailable'});
    res.setHeader('retry-after','5');
    return json(res,503,{error:'Account services are temporarily unavailable. Please try again.',code:'DATABASE_UNAVAILABLE'});
  }}
  const maxBodyBytes = ['/api/signs/contributions','/api/signs/mine'].includes(path) ? MAX_SIGN_REQUEST_BYTES : 8192;
  if (Number(req.headers['content-length']) > maxBodyBytes) return json(res, 413, { error: 'Request too large.' });
  if (mongoose.connection.readyState !== 1) return json(res, 503, { error: 'Account services are unavailable. Check MongoDB Atlas connection.' });
  try {
    const signIn = async () => {
      const token = sessionFrom(req);
      if (!token) return null;
      const session = await AccountSession.findOne({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: { $gt: new Date() } }).lean();
      return session ? Account.findById(session.accountId).lean() : null;
    };
    if(path==='/api/maintenance'&&req.method==='GET'){
      const expected=`Bearer ${process.env.CRON_SECRET||''}`,token=typeof req.headers.authorization==='string'?req.headers.authorization:'';
      if(!process.env.CRON_SECRET||Buffer.byteLength(token)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(token),Buffer.from(expected)))return json(res,401,{error:'Unauthorized.'});
      return json(res,200,await runMaintenance());
    }
    if (path === '/api/leaderboard' && req.method === 'GET') {
      const players = await Account.find().sort({ rating: -1, wins: -1, _id: 1 }).limit(20).select('displayName wins losses rating').lean();
      return json(res, 200, { players: players.map((player, index) => ({ rank: index + 1, name: player.displayName, wins: player.wins, losses: player.losses, rating: player.rating })) }, {'cache-control':'public, max-age=10, s-maxage=15, stale-while-revalidate=30'});
    }
    if (path === '/api/auth/me' && req.method === 'GET') {
      const token = sessionFrom(req);
      const session = token && await AccountSession.findOne({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: { $gt: new Date() } }).lean();
      if (session) await grantDaily(session.accountId);
      const account = session && await Account.findById(session.accountId).lean();
      return json(res, account ? 200 : 401, { account: account ? accountDetails(account) : null });
    }
    if (path === '/api/auth/logout' && req.method === 'POST') {
      const token = sessionFrom(req);
      if (token) await AccountSession.deleteOne({ tokenHash: createHash('sha256').update(token).digest('hex') });
      return json(res, 200, { ok: true }, { 'set-cookie': sessionCookie('', 0) });
    }
    if (path === '/api/auth/request-code' && req.method === 'POST') {
      const input = await readBody(req);
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Enter a valid email address.' });
      if (!hasAuthSecret()) return json(res,503,{error:'Set a non-placeholder AUTH_SECRET of at least 32 characters in hand-games/.env and restart the backend.'});
      try { mailer.checkConfiguration(); }
      catch (error) { return json(res,error.status || 503,{code:error.code,error:error.message}); }
      const key = requestIp(req), now = Date.now();
      if(sharedMode&&!await sharedStore.rate('otp',key,5,600000))return json(res,429,{error:'Too many codes requested. Wait 10 minutes.'});
      if (otpRates.size > 2000) for (const [ip, timestamps] of otpRates) {
        const active = timestamps.filter(time => now - time < 10 * 60 * 1000);
        if (active.length) otpRates.set(ip, active); else otpRates.delete(ip);
      }
      const recent = (otpRates.get(key) || []).filter(time => now - time < 10 * 60 * 1000);
      if (recent.length >= 3) return json(res, 429, { error: 'Too many requests. Try again in a few minutes.' });
      const code = randomInt(100000, 1000000).toString();
      await EmailCode.deleteMany({ email });
      await EmailCode.create({ email, name: cleanName(input.name) || cleanName(email.split('@')[0]) || 'Player', codeHash: digest(`${email}:${code}`), expiresAt: new Date(now + 10 * 60 * 1000) });
      recent.push(now); otpRates.set(key, recent);
      try {
        await mailer.sendCode(email, code);
      } catch (error) {
        await EmailCode.deleteMany({ email });
        console.error(`OTP email delivery failed (${error.code || 'GMAIL_SEND'}).`);
        return json(res, error.status || 502, { code:error.code || 'GMAIL_SEND', error:error.message || 'Could not send the code. Try again.' });
      }
      return json(res, 200, { ok: true, expiresIn: 600 });
    }
    if (path === '/api/auth/verify-code' && req.method === 'POST') {
      const { email: rawEmail, code: rawCode } = await readBody(req);
      const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
      const code = typeof rawCode === 'string' ? rawCode.trim() : '';
      if (!/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the six-digit code.' });
      const challenge = await EmailCode.findOneAndUpdate({ email, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { new: true });
      if (!challenge) return json(res, 400, { error: 'Code expired or invalid. Request a new one.' });
      const actual = Buffer.from(digest(`${email}:${code}`), 'hex'), expected = Buffer.from(challenge.codeHash, 'hex');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return json(res, 400, { error: 'Code expired or invalid. Request a new one.' });
      const consumed = await EmailCode.deleteOne({ _id: challenge._id, expiresAt: { $gt: new Date() } });
      if (!consumed.deletedCount) return json(res, 400, { error: 'Code expired or invalid. Request a new one.' });
      let account = await Account.findOne({ email });
      if (!account) account = await Account.create({ email, displayName: challenge.name || 'Player' });
      await grantDaily(account._id);
      account = await Account.findById(account._id);
      const token = randomBytes(32).toString('base64url');
      await AccountSession.create({ accountId: account._id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 30 * 86400000) });
      return json(res, 200, { account: accountDetails(account) }, { 'set-cookie': sessionCookie(token, 30 * 86400) });
    }
    if (path === '/api/signs/mine' && req.method === 'GET') {
      const account = await signIn();
      if (!account) return json(res,401,{error:'Sign in to see your saved gestures.'});
      const page=await signPage(req,{contributorId:account._id,status:'private'},'meaning gloss samples createdAt');
      return await signJson(req,res,{signs:page.items,nextCursor:page.nextCursor,ownerId:String(account._id)});
    }
    if (path === '/api/signs/mine' && req.method === 'POST') {
      const account = await signIn();
      if (!account) return json(res,401,{error:'Sign in to save your gesture.'});
      const input = await readBody(req,MAX_SIGN_REQUEST_BYTES);
      if (!input || typeof input !== 'object' || Array.isArray(input)) return json(res,400,{error:'Enter the meaning and record a gesture.'});
      const meaning = typeof input.meaning === 'string' ? input.meaning.trim().normalize('NFC') : '';
      const gloss = typeof input.gloss === 'string' ? input.gloss.trim().normalize('NFC') : '';
      if (!meaning || meaning.length>80 || !gloss || gloss.length>100) return json(res,400,{error:'Enter the Mongolian and English meaning (up to 80 and 100 characters).'});
      if (!Array.isArray(input.samples) || input.samples.length<1 || input.samples.length>5) return json(res,400,{error:'Record your gesture before saving.'});
      let samples;
      try {
        samples = input.samples.map(sample=>normalizeCaptureSample({...sample,reviewed:true}));
        if (samples.some(sample=>!sample.quality.accepted)) return json(res,400,{error:'A recording is incomplete. Please record it again.'});
      } catch { return json(res,400,{error:'The recording could not be read. Please record it again.'}); }
      const saved = await SignContribution.create({meaning,gloss,samples:await Promise.all(samples.map(storeSample)),contributorId:account._id,contributorName:account.displayName,status:'private'});
      return json(res,201,{id:String(saved._id),meaning:saved.meaning,gloss:saved.gloss});
    }
    if (path === '/api/signs/lessons' && req.method === 'GET') {
      const page=await signPage(req,{status:'approved'},'meaning gloss source samples');
      return await signJson(req,res,{lessons:page.items,nextCursor:page.nextCursor});
    }
    if (path === '/api/signs/contributions' && req.method === 'POST') {
      const account = await signIn();
      if (!account) return json(res, 401, { error: 'Sign in to contribute a sign.' });
      const input = normalizeSignContribution(await readBody(req, MAX_SIGN_REQUEST_BYTES));
      if (input.error) return json(res, 400, { error: input.error });
      const pendingCount = await SignContribution.countDocuments({ contributorId: account._id, status: 'pending' });
      if (pendingCount >= 5) return json(res, 429, { error: 'You already have five contributions waiting for review.' });
      const contribution = await SignContribution.create({
        ...input.value,
        samples: await Promise.all(input.value.samples.map(storeSample)),
        contributorId: account._id,
        contributorName: account.displayName
      });
      return json(res, 201, { id: String(contribution._id), status: contribution.status });
    }
    if (path === '/api/signs/review' && req.method === 'GET') {
      const account = await signIn();
      if (!account) return json(res, 401, { error: 'Sign in to review contributions.' });
      if (!isSignReviewer(account.email)) return json(res, 403, { error: 'Reviewer access is required.' });
      const page=await signPage(req,{status:'pending',contributorId:{$ne:account._id}},'meaning gloss source samples contributorName createdAt');
      return await signJson(req,res,{pending:page.items,nextCursor:page.nextCursor});
    }
    const reviewPath = path.match(/^\/api\/signs\/review\/([a-f\d]{24})$/i);
    if (reviewPath && req.method === 'POST') {
      const account = await signIn();
      if (!account) return json(res, 401, { error: 'Sign in to review contributions.' });
      if (!isSignReviewer(account.email)) return json(res, 403, { error: 'Reviewer access is required.' });
      const input = await readBody(req);
      if (!['approved', 'rejected'].includes(input.decision)) return json(res, 400, { error: 'Choose approve or reject.' });
      const reviewNote = typeof input.note === 'string' ? input.note.trim().slice(0, 2000) : '';
      const contribution = await SignContribution.findOneAndUpdate(
        { _id: reviewPath[1], status: 'pending', contributorId: { $ne: account._id } },
        { $set: { status: input.decision, reviewerId: account._id, reviewedAt: new Date(), reviewNote } },
        { new: true }
      ).select('_id status').lean();
      if (!contribution) return json(res, 404, { error: 'Pending contribution not found.' });
      return json(res, 200, { id: String(contribution._id), status: contribution.status });
    }
    return json(res, 404, { error: 'Not found.' });
  } catch (error) {
    console.error('Account API error:', error.message);
    return json(res, error.statusCode || 500, { error: error.statusCode === 413 ? 'Request too large.' : error.statusCode === 400 ? 'Request body must be valid JSON.' : 'Could not complete the request.' });
  }
}

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'offline' }));
    return;
  }
  if (req.url.startsWith('/api/')) { void handleApi(req, res); return; }
  res.writeHead(404); res.end('Not found');
});
const io = new Server(server, {path:sharedMode?'/api/realtime/socket.io':'/socket.io',addTrailingSlash:false,cors:{origin:[...allowedOrigins],credentials:true,methods:['GET','POST']},allowRequest:async(req,done)=>{
  if(!allowedOrigins.has(req.headers.origin))return done(null,false);
  if(sharedMode){try{await ensureRealtime();if(!await sharedStore.rate('socket-handshake',requestIp(req),60,60000))return done(null,false);}catch(error){console.error('Realtime initialization failed.',{name:error.name,code:error.codeName||error.code||'unavailable'});return done(null,false);}}
  done(null,true);
},maxHttpBufferSize:1e5,transports:sharedMode?['websocket']:['polling','websocket']});
async function authenticate(request){
  if(sharedMode)await ensureBackend();
  if (mongoose.connection.readyState !== 1) return null;
  const token=sessionFrom(request);
  if(!token)return null;
  const session=await AccountSession.findOne({tokenHash:createHash('sha256').update(token).digest('hex'),expiresAt:{$gt:new Date()}}).lean();
  return session?Account.findById(session.accountId).select('displayName').lean():null;
}
if(!sharedMode)installConversationRooms(io,authenticate);
io.use(async (socket, next) => {
  try {
    const token = sessionFrom(socket.request);
    if (token && mongoose.connection.readyState === 1) {
      const session = await AccountSession.findOne({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: { $gt: new Date() } }).lean();
      if (session) { const account = await Account.findById(session.accountId).lean(); if (account) { socket.data.accountId = account._id; socket.data.accountName = account.displayName; } }
    }
    next();
  } catch { next(); }
});

const publicScores=room=>Object.fromEntries([...room.players.values()].map((p,index)=>[`player-${index}`,room.scores.get(p.key)||0]));
const publicRoom = room => ({ code: room.code, game: room.game, stake: room.stake, status: room.status, countdown: room.status === 'countdown' ? room.countdown : null, round: room.round, bestOf: room.bestOf, bot: room.bot, coinBet: room.coinBet || 0, pot: (room.coinBet || 0) * 2, winnerName: room.winnerName, result: room.result || null, scores: publicScores(room), maxPlayers: room.game === 'rps' || room.game === 'count' || room.game === 'guess' || room.coinBet > 0 || room.bot ? 2 : MAX_PLAYERS, players: [...room.players.values()].map(p => ({ name: p.name, isBot: Boolean(p.isBot), score: room.scores.get(p.key) || 0, ready: p.ready, accepted: p.accepted, connected: Boolean(p.socketId || p.isBot), eliminated: p.eliminated, hasPlayed: room.status === 'playing' && room.moves.has(p.key) })) });
const broadcast = room => {
  const data = publicRoom(room);
  const players = [...room.players.values()];
  for (const player of players) if (player.socketId) io.to(player.socketId).emit('room:update', { ...data, myIndex: players.findIndex(entry => entry.key === player.key) });
};
const tellError = (socket, message) => socket.emit('app:error', { message });

async function finish(room, winnerKey, reason = 'win') {
  if (!['playing', 'intermission'].includes(room.status)) return;
  const winner = winnerKey ? room.players.get(winnerKey) : null;
  room.status = 'settling'; broadcast(room);
  if (room.potId) {
    try { await settlePot(room.potId, reason === 'draw' ? null : winner?.accountId); }
    catch { setTimeout(() => { room.status = 'playing'; void finish(room, winnerKey, reason); }, 5000).unref(); return; }
  }
  room.status = 'finished'; room.finishedAt = Date.now(); room.winnerName = winner?.name || (reason === 'draw' ? 'Тэнцлээ' : 'Тоглолт дууслаа');
  const record = { coinBet: room.coinBet || 0, potId: room.potId, roomCode: room.code, game: room.game, bestOf: room.bestOf, stake: room.stake, winnerName: room.winnerName, players: [...room.players.values()].map(p => ({ name: p.name, accountId: p.accountId, result: p.key === winnerKey ? 'winner' : reason === 'draw' ? 'draw' : 'lost' })), rounds: room.history };
  const writes = [];
  if (mongoose.connection.readyState === 1) writes.push(Match.create(record).catch(error => console.error('Could not save match', error.message)));
  if (mongoose.connection.readyState === 1 && !room.bot) for (const player of room.players.values()) if (player.accountId) {
    const winner = player.key === winnerKey;
    const draw = reason === 'draw';
    writes.push(Account.updateOne({ _id: player.accountId }, [{ $set: { wins: { $add: [{ $ifNull: ['$wins', 0] }, winner ? 1 : 0] }, losses: { $add: [{ $ifNull: ['$losses', 0] }, winner || draw ? 0 : 1] }, rating: { $max: [0, { $add: [{ $ifNull: ['$rating', 1000] }, winner ? 20 : draw ? 0 : -8] }] } } }]).catch(error => console.error('Could not update player stats', error.message)));
  }
  await Promise.all(writes);
  room.result = { coinBet: room.coinBet || 0, pot: (room.coinBet || 0) * room.players.size, winnerName: room.winnerName, reason, stake: room.stake, game: room.game, scores: publicScores(room) };
  io.to(room.code).emit('match:finished', room.result);
  broadcast(room);
}

async function startMatchCountdown(room) {
  room.nextRoundId = null;
  const countdownId = randomUUID();
  room.status = 'countdown';
  room.countdownId = countdownId;
  for (let count = 3; count > 0; count--) {
    if (room.status !== 'countdown' || room.countdownId !== countdownId) return;
    room.countdown = count;
    broadcast(room);
    io.to(room.code).emit('match:countdown', { count, round: room.round });
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  if (room.status !== 'countdown' || room.countdownId !== countdownId) return;
  room.countdown = null;
  room.countdownId = null;
  room.status = 'playing';
  room.deadline = Date.now() + ROUND_MS;
  io.to(room.code).emit('match:started', { game: room.game, stake: room.stake, round: room.round });
  broadcast(room);
  startRoundClock(room);
}

function scheduleNextRound(room) {
  if (room.status !== 'intermission') return;
  const nextRoundId = randomUUID();
  room.nextRoundId = nextRoundId;
  setTimeout(() => {
    if (room.status !== 'intermission' || room.nextRoundId !== nextRoundId) return;
    const disconnectedPlayers = [...room.players.values()].some(player => !player.eliminated && !player.isBot && !player.socketId);
    if (disconnectedPlayers) return;
    void startMatchCountdown(room);
  }, 1500);
}

function startRoundClock(room) {
  const expectedRound = room.round;
  setTimeout(() => {
    if (room.status !== 'playing' || room.round !== expectedRound) return;
    const missing = [...room.players.values()].filter(player => player.socketId && !player.eliminated && !room.moves.has(player.key));
    if (!missing.length) return;
    for (const player of missing) player.eliminated = true;
    io.to(room.code).emit('round:timeout', { seconds: 20 });
    const survivors = [...room.players.values()].filter(player => (player.socketId || player.isBot) && !player.eliminated);
    if (survivors.length <= 1) return finish(room, survivors[0]?.key, survivors.length ? 'win' : 'draw');
    resolveRound(room);
  }, ROUND_MS);
}

function resolveRound(room) {
  const active = [...room.players.values()].filter(player => (player.socketId || player.isBot) && !player.eliminated);
  if (active.length === 1) return finish(room, active[0].key);
  if (active.length === 0) return finish(room, null, 'draw');
  if (active.some(player => !room.moves.has(player.key))) return;
  const roundMoves = active.map(player => ({ player, move: room.moves.get(player.key) }));
  const distinct = [...new Set(roundMoves.map(entry => entry.move))];
  if (active.length === 2) {
    const target = room.game === 'guess' ? randomInt(6) : null;
    const result = beats(room.game, roundMoves[0].move, roundMoves[1].move, target);
    let outcome = 'Тэнцээ — дахин тоглоно';
    if (result !== 0) {
      const winner = result > 0 ? roundMoves[0].player : roundMoves[1].player;
      room.scores.set(winner.key, (room.scores.get(winner.key) || 0) + 1);
      outcome = `${winner.name} үе авлаа`;
    }
    room.history.push({ moves: roundMoves.map(({ player, move }) => ({ player: player.name, move })), outcome });
    const winsNeeded = Math.ceil(room.bestOf / 2);
    const seriesWinner = active.find(player => (room.scores.get(player.key) || 0) >= winsNeeded);
    const resultData = { round: room.round, moves: roundMoves.map(({ player, move }) => ({ name: player.name, move })), outcome, target, scores: publicScores(room), scoreboard: [...room.players.values()].map(player => ({ name: player.name, score: room.scores.get(player.key) || 0 })) };
    room.round++; room.moves.clear();
    io.to(room.code).emit('round:result', resultData);
    if (seriesWinner) return finish(room, seriesWinner.key);
    room.status = 'intermission';
    for (const player of room.players.values()) player.ready = !player.eliminated;
    broadcast(room);
    scheduleNextRound(room);
    return;
  }
  let outcome = 'Тэнцээ — дахин хуруудна';
  if (room.game === 'huruudah' && active.length > 2 && distinct.length > 2) {
    outcome = 'Гурваас олон өөр хуруу гарлаа — бүгд дахин хуруудна';
  } else {
    const beaten = new Set();
    for (let i = 0; i < roundMoves.length; i++) for (let j = i + 1; j < roundMoves.length; j++) {
      const result = beats(room.game, roundMoves[i].move, roundMoves[j].move);
      if (result === 1) beaten.add(roundMoves[j].player.key);
      if (result === -1) beaten.add(roundMoves[i].player.key);
    }
    if (beaten.size) {
      for (const key of beaten) { const player = room.players.get(key); if (player) player.eliminated = true; }
      outcome = `${beaten.size} тоглогч хасагдлаа`;
    }
  }
  room.history.push({ moves: roundMoves.map(({ player, move }) => ({ player: player.name, move })), outcome });
  room.round++; room.moves.clear();
  io.to(room.code).emit('round:result', { round: room.round - 1, moves: roundMoves.map(({ player, move }) => ({ name: player.name, move })), outcome, scoreboard: [...room.players.values()].map(player => ({ name: player.name, score: room.scores.get(player.key) || 0 })) });
  const survivors = [...room.players.values()].filter(p => !p.eliminated && p.socketId);
  if (survivors.length <= 1) return finish(room, survivors[0]?.key, survivors.length ? 'win' : 'draw');
  room.status = 'intermission';
  for (const player of room.players.values()) player.ready = !player.eliminated;
  broadcast(room);
  scheduleNextRound(room);
}

function rate(socket, event) {
  const now = Date.now(), list = socket.data.events ??= [];
  socket.data.events = list.filter(t => now - t < 5000);
  if (socket.data.events.length >= 30) { tellError(socket, 'Хэт олон хүсэлт илгээлээ. Түр хүлээнэ үү.'); return false; }
  socket.data.events.push(now); return true;
}

if(!sharedMode)io.on('connection', socket => {
  socket.onAny(event => { if (!rate(socket, event)) socket.disconnect(true); });
  socket.on('room:create', ({ name, game, stake, bestOf = 1, bot = false, coinBet = 0 } = {}) => {
    name = cleanName(name); stake = bot ? '' : cleanStake(stake);
    if (!name || !isValidGame(game) || ![1, 3, 5].includes(bestOf) || typeof bot !== 'boolean') return tellError(socket, 'Нэр, тоглоом болон тоглолтын тохиргоогоо шалгана уу.');
    if (isCashStake(stake)) return tellError(socket, 'Мөнгөн бооцоо дэмжихгүй. Мөнгөн бус сорилт тохируулна уу.');
    if (rooms.size >= MAX_ROOMS) return tellError(socket, 'Өрөөний сервер ачаалалтай байна. Дараа дахин оролдоно уу.');
    if (!Number.isSafeInteger(coinBet) || coinBet < 0 || coinBet > 10000 || (coinBet > 0 && (bot || !socket.data.accountId || !walletReady))) return tellError(socket, 'Coin bets require sign-in, a connected database, and a human opponent (0–10000 coins).');
    leaveRoom(socket, true);
    let code; do { code = randomInt(100000, 1000000).toString(); } while (rooms.has(code));
    const key = randomUUID();
    const players = new Map([[key, { key, name, accountId: socket.data.accountId, socketId: socket.id, ready: false, accepted: true, eliminated: false }]]);
    if (bot) { const botKey = randomUUID(); players.set(botKey, { key: botKey, name: 'ARENA BOT', isBot: true, socketId: null, ready: true, accepted: true, eliminated: false }); }
    const room = { code, game, stake, bestOf, bot, coinBet, scores: new Map([...players.keys()].map(playerKey => [playerKey, 0])), status: 'lobby', round: 1, lastActivity: Date.now(), players, moves: new Map(), history: [] };
    rooms.set(code, room); socket.data.key = key; socket.data.roomCode = code; socket.join(code); socket.emit('room:joined', { code, playerKey: key }); broadcast(room);
  });
  socket.on('room:join', ({ name, code, playerKey } = {}) => {
    name = cleanName(name); code = typeof code === 'string' ? code.replace(/\D/g, '').slice(0, 6) : '';
    const room = rooms.get(code); if (!name || !room) return tellError(socket, 'Өрөө олдсонгүй. Кодоо шалгана уу.');
    if (socket.data.roomCode === code) {
      const currentPlayer = room.players.get(socket.data.key);
      if (currentPlayer) {
        socket.emit('room:joined', { code, playerKey: currentPlayer.key });
        broadcast(room);
        return;
      }
    }
    if (room.coinBet > 0 && (!socket.data.accountId || [...room.players.values()].some(p => String(p.accountId) === String(socket.data.accountId) && p.key !== playerKey))) return tellError(socket, 'Coin rooms need a different signed-in account for each player.');
    let player = playerKey && room.players.get(playerKey);
    if(player&&room.coinBet>0&&String(player.accountId)!==String(socket.data.accountId))return tellError(socket,'Coin room reconnect requires the original account.');
    if (player && player.socketId && player.socketId !== socket.id) return tellError(socket, 'Энэ тоглогч аль хэдийн холбогдсон байна.');
    if (!player && (room.status !== 'lobby' || room.players.size >= (room.game === 'rps' || room.game === 'count' || room.game === 'guess' || room.coinBet > 0 || room.bot ? 2 : MAX_PLAYERS))) return tellError(socket, 'Өрөө дүүрсэн эсвэл тоглолт эхэлсэн байна.');
    if (socket.data.roomCode && socket.data.roomCode !== code) leaveRoom(socket, true);
    if (player) {
      player.socketId = socket.id; player.name = name;
    }
    else {
      const key = randomUUID(); player = { key, name, accountId: socket.data.accountId, socketId: socket.id, ready: false, accepted: !room.stake&&room.coinBet===0, eliminated: false }; room.players.set(key, player); room.scores.set(key, 0);
      if (room.players.size > 2) room.bestOf = 1;
    }
    room.lastActivity = Date.now(); socket.data.key = player.key; socket.data.roomCode = code; socket.join(code); socket.emit('room:joined', { code, playerKey: player.key }); broadcast(room);
    if (room.status === 'intermission') scheduleNextRound(room);
  });
  socket.on('room:ready', async value => {
    const room = rooms.get(socket.data.roomCode); const player = room?.players.get(socket.data.key);
    if (!room || !player || room.status !== 'lobby' || player.eliminated || typeof value !== 'boolean') return;
    player.ready = value; broadcast(room);
    const connected = [...room.players.values()].filter(p => !p.eliminated && (p.socketId || p.isBot));
    if (connected.length >= 2 && connected.every(p => p.ready && p.accepted)) {
      if (room.status === 'lobby') {
        room.status = 'starting'; broadcast(room);
        try { if (room.coinBet > 0) { if (!walletReady) throw new Error('Coin wallet is reconnecting. Try again shortly.'); await reservePot(room, connected); } }
        catch (error) { room.status = 'lobby'; for (const p of room.players.values()) p.ready = Boolean(p.isBot); io.to(room.code).emit('app:error', { message: error.message }); broadcast(room); return; }
      }
      await startMatchCountdown(room);
    }
  });
  socket.on('stake:accept', accepted => {
    const room = rooms.get(socket.data.roomCode); const player = room?.players.get(socket.data.key);
    if (!room || !player || room.status !== 'lobby' || typeof accepted !== 'boolean') return;
    player.accepted = accepted; broadcast(room);
  });
  socket.on('round:move', move => {
    const room = rooms.get(socket.data.roomCode); const player = room?.players.get(socket.data.key);
    if (!room || !player || room.status !== 'playing' || player.eliminated || !isValidMove(room.game, move) || room.moves.has(player.key)) return;
    room.moves.set(player.key, move); broadcast(room);
    if (room.bot) {
      const bot = [...room.players.values()].find(entry => entry.isBot);
      const round = room.round;
      setTimeout(() => {
        if (room.status !== 'playing' || room.round !== round || room.moves.has(bot.key)) return;
        const choices = room.game === 'rps' ? ['rock', 'paper', 'scissors'] : (room.game === 'count' || room.game === 'guess') ? Array.from({ length: 6 }, (_, index) => `count-${index}`) : fingerNames;
        room.moves.set(bot.key, choices[randomInt(choices.length)]);
        resolveRound(room);
      }, 550);
    }
    resolveRound(room);
  });
  socket.on('room:leave', () => leaveRoom(socket, true));
  socket.on('disconnect', () => leaveRoom(socket, false));
});

function leaveRoom(socket, permanent) {
  const room = rooms.get(socket.data.roomCode);
  if (!room) return;
  const player = room.players.get(socket.data.key); if (!player || player.socketId !== socket.id) return;
  socket.leave(room.code); socket.data.key = null; socket.data.roomCode = null;
  player.socketId = null; player.ready = false;
  if (room.status === 'intermission') room.nextRoundId = null;
  if (room.status === 'countdown') {
    room.status = room.round > 1 ? 'intermission' : 'lobby';
    room.countdown = null;
    room.countdownId = null;
    if (room.status === 'lobby') for (const entry of room.players.values()) if (!entry.isBot) entry.ready = false;
    if (permanent && room.status === 'lobby') { room.players.delete(player.key); room.scores.delete(player.key); }
  }
  if (room.status === 'lobby' && permanent) { room.players.delete(player.key); room.scores.delete(player.key); }
  broadcast(room);
  if (room.status === 'intermission' && permanent) {
    const survivors = [...room.players.values()].filter(entry => !entry.eliminated && (entry.socketId || entry.isBot));
    if (survivors.length <= 1) return finish(room, survivors[0]?.key, survivors.length ? 'win' : 'draw');
  }
  if (room.status === 'playing') {
    setTimeout(() => {
      if (player.socketId || room.status !== 'playing') return;
      if (room.players.size === 2) { const survivor = [...room.players.values()].find(p => p.socketId || p.isBot); void finish(room, survivor?.key, survivor ? 'win' : 'draw'); }
      else { player.eliminated = true; room.moves.delete(player.key); resolveRound(room); }
  }, 25_000);
  }
}

if(!sharedMode)setInterval(() => {
  for (const [code, room] of rooms) {
    if (room.status === 'finished' && Date.now() - room.finishedAt > 60 * 60 * 1000) rooms.delete(code);
    else if (room.status === 'lobby' && (room.players.size === 0 || (room.lastActivity && Date.now() - room.lastActivity > 30 * 60 * 1000))) rooms.delete(code);
  }
}, 10 * 60 * 1000).unref();

export async function ensureBackend(){
  if(!bootstrapPromise)bootstrapPromise=(async()=>{
    if(!process.env.MONGODB_URI)throw new Error('MONGODB_URI is required.');
    await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:5000,maxPoolSize:sharedMode?5:10,minPoolSize:0,maxIdleTimeMS:60000});
    await Promise.all([Account.init(),AccountSession.init(),EmailCode.init(),SignContribution.init(),CoinPot.init(),Match.init()]);
    if(sharedMode){
      sharedStore=createSharedRealtimeStore(mongoose.connection,io);await sharedStore.init();
    }else for(const pot of await CoinPot.find({state:'held',runtime:{$ne:'shared'}}).lean())await settlePot(pot._id);
    walletReady=true;console.log('MongoDB connected; coin wallet ready.');
  })().catch(error=>{bootstrapPromise=null;throw error;});
  await bootstrapPromise;
  await ensureDatabaseReady();
}
export async function ensureRealtime(){
  await ensureBackend();if(!sharedMode)return;
  if(realtimePromise)return realtimePromise;
  realtimePromise=(async()=>{
    const packets=mongoose.connection.db.collection('handplay_socket_events');
    await packets.createIndex({createdAt:1},{expireAfterSeconds:60});
    io.adapter(createAdapter(packets,{addCreatedAtField:true}));
    sharedGames=installSharedGames({io,store:sharedStore,Account,Match,wallet:{grantDaily,settlePot,reservePot},authenticate});
    installSharedConversations({io,store:sharedStore,authenticate});
    let ticking=false;
    sharedTimer=setInterval(async()=>{
      if(ticking||!io.engine.clientsCount||mongoose.connection.readyState!==1)return;
      ticking=true;try{await sharedGames.tick();}catch{console.error('Shared room deadline processing failed; retrying.');}finally{ticking=false;}
    },250);sharedTimer.unref();
  })().catch(error=>{realtimePromise=null;throw error;});
  return realtimePromise;
}
export async function runMaintenance(){await ensureRealtime();if(!sharedGames)throw new Error('Shared realtime is required.');for(let i=0;i<10;i++)await sharedGames.tick();return {ok:true};}
async function connectMongo(attempt=0){
  try{await (sharedMode?ensureRealtime():ensureBackend());}
  catch(error){
    const authFailed=error.codeName==='AuthenticationFailed'||/bad auth|authentication failed/i.test(error.message);
    console.error(authFailed?'MongoDB Atlas rejected database credentials.':'MongoDB unavailable; retrying connection.');
    if(!authFailed){const retry=setTimeout(()=>connectMongo(attempt+1),Math.min(30000,1000*2**Math.min(attempt,5)));retry.unref();}
  }
}

mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected; waiting for the driver to reconnect.'));
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected.'));

server.on('error', error => {
  console.error(`Game server could not listen on port ${PORT}: ${error.message}`);
  process.exitCode = 1;
});
if(standalone)server.listen(PORT, () => {
  console.log(`Game server listening at http://localhost:${PORT} (allowed website origin: ${ORIGIN})`);
  if (process.env.MONGODB_URI) void connectMongo();
  else console.warn('MONGODB_URI is unset; account services and match persistence are unavailable.');
});

export default server;
