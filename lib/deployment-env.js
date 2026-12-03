export function deploymentIssues(env){
  const issues=[];
  if(!/^mongodb(?:\+srv)?:\/\//.test(env.MONGODB_URI||''))issues.push('MONGODB_URI');
  if(!env.AUTH_SECRET||env.AUTH_SECRET.length<32||/placeholder|replace|your[-_ ]|change[-_ ]me/i.test(env.AUTH_SECRET))issues.push('AUTH_SECRET');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.GMAIL_USER||''))issues.push('GMAIL_USER');
  if(!/^[A-Za-z0-9]{16}$/.test((env.GMAIL_APP_PASSWORD||'').replace(/\s/g,'')))issues.push('GMAIL_APP_PASSWORD');
  if(!env.CRON_SECRET||env.CRON_SECRET.length<32||/placeholder|replace|your[-_ ]/i.test(env.CRON_SECRET))issues.push('CRON_SECRET');
  if(env.APP_ORIGIN){try{const url=new URL(env.APP_ORIGIN);if(url.protocol!=='https:'||url.origin!==env.APP_ORIGIN)issues.push('APP_ORIGIN');}catch{issues.push('APP_ORIGIN');}}
  if(env.NEXT_PUBLIC_GAME_SERVER_URL?.trim())issues.push('NEXT_PUBLIC_GAME_SERVER_URL (leave unset for same-project hosting)');
  return issues;
}
