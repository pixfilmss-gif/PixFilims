import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { reply } from './response.mjs';

export function inquiryHandler(db, salt, origins) {
const options = new Set(['','Live Action Production','AI Filmmaking','Hybrid Production','Creative Development']);
return async function inquiry(req,res) {
 if (req.method !== 'POST') return reply(res,405,{error:'Use POST.'});
 if (!origins.has(req.headers.origin)) return reply(res,403,{error:'Invalid origin.'});
 if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(res,415,{error:'JSON required.'});
 const now = Date.now();
 const peer = req.socket.remoteAddress || '';
 const forwarded = req.headers['x-real-ip'];
 const trusted = process.env.PIX_TRUST_LOCAL_PROXY === '1' && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer);
 const address = trusted && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : peer;
 const client = createHmac('sha256',salt).update(address).digest('hex');
 db.prepare('DELETE FROM attempts WHERE time < ?').run(now-600000);
 if (db.prepare('SELECT count(*) AS n FROM attempts WHERE client=?').get(client).n >= 12) {
  res.setHeader('Retry-After','600');
  return reply(res,429,{error:'Please try again in ten minutes.'});
 }
 db.prepare('INSERT INTO attempts VALUES (?,?)').run(client,now);
 const chunks = [];
 let bytes = 0;
 for await (const chunk of req) {
  bytes += chunk.length;
  if (bytes > 32768) return reply(res,413,{error:'Inquiry is too large.'});
  chunks.push(chunk);
 }
 let values;
 try { values = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return reply(res,400,{error:'Invalid JSON.'}); }
 const keys = ['id','name','email','phone','type','details'];
 if (!keys.every(k=>typeof values?.[k]==='string')) return reply(res,422,{error:'Check the inquiry fields.'});
 const [id,name,email,phone,type,details] = keys.map(k=>values[k].trim());
 const digits = phone.replace(/\D/g,'');
 if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !name || name.length>120 ||
     !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
     !/^\+?[\d ().-]+$/.test(phone) || phone.length>27 || digits.length<7 || digits.length>15 ||
     !options.has(type) || !details || details.length>5000) return reply(res,422,{error:'Check the inquiry fields.'});
 const inserted = db.prepare('INSERT INTO inquiries(id,name,email,phone,type,details) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').run(id,name,email,phone,type,details);
 if (!inserted.changes) {
  const old = db.prepare('SELECT * FROM inquiries WHERE id=?').get(id);
  if (!keys.every(k=>old[k]===values[k].trim())) return reply(res,409,{error:'Please prepare the inquiry again.'});
 }
 reply(res,inserted.changes ? 201 : 200,{received:true});
}
}
