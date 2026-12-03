import test from 'node:test';
import assert from 'node:assert/strict';
import { createGmailMailer, gmailConfiguration } from '../lib/email-delivery.js';
const config={GMAIL_USER:'sender@gmail.com',GMAIL_APP_PASSWORD:'abcd efgh ijkl mnop'};

test('Gmail uses grouped app-password credentials and no Resend configuration',async()=>{
 assert.deepEqual(gmailConfiguration(config),{user:'sender@gmail.com',pass:'abcdefghijklmnop'});
 let transportOptions, sent, builds=0;
 const mailer=createGmailMailer(config,options=>{transportOptions=options;builds++;return {async sendMail(message){sent=message;return {accepted:[message.to],rejected:[]};}};});
 mailer.checkConfiguration();await mailer.sendCode('other@outlook.com','123456');
 assert.equal(transportOptions.host,'smtp.gmail.com');assert.equal(transportOptions.port,465);assert.equal(transportOptions.secure,true);assert.equal(transportOptions.auth.pass,'abcdefghijklmnop');assert.equal(sent.from.address,config.GMAIL_USER);assert.equal(sent.to,'other@outlook.com');assert.match(sent.text,/123456/);assert.equal(transportOptions.debug,false);
 await mailer.sendCode('another@gmail.com','654321');assert.equal(builds,1);
});

test('missing Gmail configuration fails before making a network connection',()=>{
 assert.throws(()=>gmailConfiguration({}),/GMAIL_USER/);
 assert.throws(()=>gmailConfiguration({...config,GMAIL_APP_PASSWORD:'short'}),/16-character/);
 assert.throws(()=>gmailConfiguration({...config,GMAIL_USER:'sender@gmail.com\r\nBcc:bad@example.com'}));
});

test('Gmail errors are actionable and never echo provider secrets',async()=>{
 for(const [provider,expected] of [[{code:'EAUTH'},'GMAIL_AUTH'],[{code:'ETIMEDOUT'},'GMAIL_CONNECTION'],[{responseCode:454},'GMAIL_LIMIT'],[{},'GMAIL_SEND']]){
  const mailer=createGmailMailer(config,()=>({async sendMail(){throw {...provider,message:'sensitive provider response'};}}));
  await assert.rejects(mailer.sendCode('person@gmail.com','123456'),error=>error.code===expected&&!error.message.includes('sensitive'));
 }
 const mailer=createGmailMailer(config,()=>({async sendMail(){return {accepted:[],rejected:['bad@example.test']};}}));
 await assert.rejects(mailer.sendCode('bad@example.test','123456'),error=>error.code==='GMAIL_RECIPIENT');
 await assert.rejects(mailer.sendCode('bad\r\naddress','123456'),error=>error.code==='EMAIL_INPUT');
});
