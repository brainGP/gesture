import { deploymentIssues } from '../lib/deployment-env.js';
if(process.env.VERCEL==='1'){
  const issues=deploymentIssues(process.env);
  if(issues.length){console.error('Set valid Vercel deployment environment variables: '+issues.join(', ')+'. Values were not printed.');process.exitCode=1;}
}
