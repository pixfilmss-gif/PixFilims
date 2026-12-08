import { createReadStream, readdirSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { reply } from './response.mjs';

export function staticHandler(root) {
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4'};
const files = new Map();
for (const dir of ['', 'assets']) {
 for (const entry of readdirSync(path.join(root,dir), {withFileTypes:true})) {
  const mime = types[path.extname(entry.name)];
  if (!entry.isFile() || !mime) continue;
  const key = path.posix.join('/',dir,entry.name);
  const file = path.join(root,key);
  const stat = statSync(file);
  files.set(key,{file, mime, size:stat.size, tag:`W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`});
 }
}
return async function serve(req,res,key) {
 // Preserve URLs from the previous site's sitemap and directory-based build.
 const legacy = /^\/(works|services|service-details|clients|about|contact)(?:\/index\.html|\/)?$/.exec(key);
 if (legacy) {
  const name = legacy[1] === 'works' ? 'work' : legacy[1] === 'service-details' ? 'services' : legacy[1];
  const query = req.url.indexOf('?');
  const location = '/' + name + '.html' + (query < 0 ? '' : req.url.slice(query));
  res.writeHead(308,{Location:location});
  return res.end();
 }
 const asset = files.get(key==='/' ? '/index.html' : key);
 if (!asset) return reply(res,404,{error:'Page unavailable.'});
 const {file,size,mime,tag} = asset;
 res.setHeader('Cache-Control',key.startsWith('/assets/')?'public, max-age=3600':'no-cache');
 res.setHeader('ETag',tag);
 if (req.headers['if-none-match']===tag) {res.writeHead(304);return res.end();}
 let start=0,end=size-1,status=200;
 if (mime==='video/mp4') {
  res.setHeader('Accept-Ranges','bytes');
  if (req.headers.range) {
   const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
   if (m && (m[1]||m[2])) {
    start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
    end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
   } else start=size;
   if (start>end || start>=size) {res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
   res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);status=206;
  }
 }
 res.writeHead(status,{'Content-Type':mime,'Content-Length':end-start+1});
 if (req.method==='HEAD') return res.end();
 await pipeline(createReadStream(file,{start,end}),res);
}
}
