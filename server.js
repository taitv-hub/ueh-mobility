import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = process.cwd();
const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg',
  '.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json',
  '.glb':'model/gltf-binary','.mp4':'video/mp4'
};
createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    const file=resolve(root,'.'+decodeURIComponent(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep)) throw Error();
    const body=await readFile(file), type=types[extname(file)] || 'application/octet-stream';
    const headers={'Content-Type':type,'Cache-Control':'no-store'};
    const range=type==='video/mp4' && typeof req.headers.range==='string'
      ? /^bytes=(\d+)-(\d*)$/.exec(req.headers.range):null;
    if(type==='video/mp4') headers['Accept-Ranges']='bytes';
    if(range) {
      const from=Number(range[1]), last=range[2]?Math.min(body.length-1,Number(range[2])):body.length-1;
      if(!Number.isSafeInteger(from)||!Number.isSafeInteger(last)||from>last) {
        res.writeHead(416,{...headers,'Content-Range':'bytes */'+body.length});res.end();return;
      }
      res.writeHead(206,{...headers,'Content-Range':`bytes ${from}-${last}/${body.length}`,'Content-Length':last-from+1});
      res.end(req.method==='HEAD'?undefined:body.subarray(from,last+1));return;
    }
    res.writeHead(200,{...headers,'Content-Length':body.length});
    res.end(req.method==='HEAD'?undefined:body);
  } catch {res.writeHead(404);res.end('Not found');}
}).listen(4173,'127.0.0.1',()=>console.log('CampusLink: http://127.0.0.1:4173'));
