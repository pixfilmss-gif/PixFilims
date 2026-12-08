import http from 'node:http';
import { adminHandler } from './backend/admin.mjs';
import { staticHandler } from './backend/static.mjs';
import { inquiryHandler } from './backend/inquiry.mjs';
import { reply } from './backend/response.mjs';
import { realpathSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const base = path.dirname(fileURLToPath(import.meta.url));
const root = realpathSync(path.join(base, 'public'));
const data = path.resolve(process.env.PIX_DATA || path.join(base, 'private'));
if (data === root || data.startsWith(root + path.sep)) throw Error('Use a private data directory.');
mkdirSync(data, { recursive: true, mode: 0o700 });
const relative = path.relative(root, realpathSync(data));
if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) throw Error('Use a private data directory.');
const db = new DatabaseSync(path.join(data, 'inquiries.sqlite'));
db.exec(`PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS inquiries (
 id TEXT PRIMARY KEY, received TEXT DEFAULT CURRENT_TIMESTAMP, name TEXT, email TEXT,
 phone TEXT, type TEXT, details TEXT);
CREATE TABLE IF NOT EXISTS attempts (client TEXT, time INTEGER);
CREATE INDEX IF NOT EXISTS attempts_by_client ON attempts(client,time);`);
if (process.argv.includes('--inbox')) {
 console.log(JSON.stringify(db.prepare('SELECT * FROM inquiries ORDER BY received DESC').all(), null, 2));
 db.close();
 process.exit(0);
}

const port = Number(process.env.PORT || 4387);
const host = process.env.HOST || '127.0.0.1';
const configured = process.env.PIX_ORIGIN;
if (configured && (new URL(configured).origin !== configured || !configured.startsWith('https://'))) throw Error('PIX_ORIGIN must be an exact HTTPS origin.');
if (!configured && !['127.0.0.1','localhost','::1'].includes(host)) throw Error('Set PIX_ORIGIN before enabling external access.');
const origins = new Set(configured ? [configured] : ['localhost','127.0.0.1','[::1]'].map(h=>'http://'+h+':'+port));
db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value BLOB NOT NULL)');
db.prepare('INSERT OR IGNORE INTO settings VALUES (?,?)').run('rate-key',randomBytes(32));
const salt = db.prepare('SELECT value FROM settings WHERE key=?').get('rate-key').value;
const inquiry = inquiryHandler(db,salt,origins);
const admin = adminHandler(db,salt,origins);
const serve = staticHandler(root);
async function handle(req,res) {
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src https://www.facebook.com");
 const key = req.url.split('?')[0];
 if (key==='/admin' || key.startsWith('/admin/')) return admin(req,res);
 if (key==='/api/inquiries') return inquiry(req,res);
 if (!['HEAD','GET'].includes(req.method)) return reply(res,405,{error:'Method unavailable.'});
 return serve(req,res,key);
}
const server=http.createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>handle(req,res).catch(()=>{
 if (!res.headersSent && !res.destroyed) reply(res,500,{error:'Please try again.'});
 else res.destroy();
}));
server.setTimeout(30000, socket=>socket.destroy());
server.listen(port,host);
