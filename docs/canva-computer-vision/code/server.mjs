import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
// Зөвхөн энэ demo хавтас, loopback. .env болон repository файлуудыг serve хийхгүй.
http.createServer(async(req,res)=>{
  try {
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const target=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!target.startsWith(root)||!types[path.extname(target)]){res.writeHead(404).end();return;}
    const bytes=await readFile(target);
    res.writeHead(200,{'Content-Type':types[path.extname(target)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404).end();}
}).listen(8097,'127.0.0.1',()=>console.log('Demo: http://127.0.0.1:8097 — stop: Ctrl+C'));
