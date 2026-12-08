import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const address = 'pixfilmss@gmail.com';
const minute = 60_000;
const mailScript = fileURLToPath(new URL('./admin-mail.py', import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function sendCode(code) {
  if (!process.env.PIX_SMTP_HOST || !process.env.PIX_MAIL_FROM) throw Error('Mail unavailable');
  return new Promise((resolve,reject) => {
    const child = spawn(process.env.PIX_PYTHON || 'python', [mailScript], {
      stdio:['pipe','ignore','ignore'], windowsHide:true, timeout:25000
    });
    child.on('error',reject);
    child.stdin.on('error',reject);
    child.on('close',status=>status===0 ? resolve() : reject(Error('Mail unavailable')));
    child.stdin.end(code);
  });
}

function page(res, status, title, content) {
  res.writeHead(status, {'Content-Type':'text/html; charset=utf-8'});
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} · PIX Films</title>
  <style>*{box-sizing:border-box}body{margin:0;background:#181816;color:#f4eee5;font:16px/1.55 "Segoe UI",sans-serif}header{border-bottom:1px solid #4f4639;padding:18px max(6vw,20px)}header img{width:85px;display:block}main{max-width:780px;margin:6vh auto;padding:0 20px}h1{font:normal clamp(32px,5vw,52px) Georgia,serif;margin:0 0 18px}form,article{border:1px solid #554c3f;border-radius:12px;background:#24231f;padding:20px;margin:16px 0}label,input{display:block}input{width:100%;padding:12px;background:#171715;border:1px solid #80735e;border-radius:6px;color:inherit;font:inherit;margin:6px 0 14px}button{font:inherit;color:#27231c;background:#e0c494;border:0;border-radius:6px;padding:10px 18px;cursor:pointer}a{color:#e0c494}p{overflow-wrap:anywhere}.details{white-space:pre-wrap}small{color:#c6baa6}form.logout{border:0;padding:0;background:none}nav{display:flex;gap:18px}h2{overflow-wrap:anywhere}</style>
  <header><img src="/assets/pix-master.webp" alt="PIX Films"></header><main><h1>${title}</h1>${content}</main></html>`);
}
const login = '<form method="post" action="/admin/code"><label>Admin email<input type="email" name="email" required autocomplete="username" maxlength="254"></label><button>Send sign-in code</button></form>';
const verify = '<form method="post" action="/admin/verify"><label>Email code<input name="code" required autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8"></label><button>Sign in</button></form>';
function redirect(res) { res.writeHead(303,{Location:'/admin'}); res.end(); }

export function adminHandler(db, secret, origins, deliver = sendCode) {
  db.exec(`CREATE TABLE IF NOT EXISTS admin_codes (
    ticket TEXT PRIMARY KEY, proof TEXT NOT NULL, issued INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS admin_sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_mail_limits (issued INTEGER NOT NULL);`);
  const secure = Boolean(process.env.PIX_ORIGIN);
  const prefix = secure ? '__Secure-pix_' : 'pix_';
  const cookie = (key,value,seconds) => `${prefix}${key}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`;
  const proof = (ticket, code) => createHmac('sha256',secret).update(ticket+':'+code).digest('hex');
  return async function admin(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const url = new URL(req.url,'http://localhost');
    const now = Date.now();
    const cookies = new Map((req.headers.cookie || '').split(';').map(c=>c.trim().split('=')));
    const session = digest(cookies.get(prefix+'session') || '');
    const ticket = digest(cookies.get(prefix+'ticket') || '');
    db.prepare('DELETE FROM admin_sessions WHERE expires<=?').run(now);
    db.prepare('DELETE FROM admin_codes WHERE issued<=?').run(now-10*minute);
    const signedIn = db.prepare('SELECT 1 FROM admin_sessions WHERE token=?').get(session);
    if (req.method==='GET' && ['/admin','/admin/'].includes(url.pathname)) {
      if (!signedIn) {
        const active = db.prepare('SELECT 1 FROM admin_codes WHERE ticket=? AND tries<5').get(ticket);
        return page(res,200,'Studio sign-in',active && !url.searchParams.has('new') ? verify : login);
      }
      const total = db.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n;
      const last = Math.max(1,Math.ceil(total/20));
      const number = Math.min(last,Math.max(1,parseInt(url.searchParams.get('page'),10)||1));
      const rows = db.prepare('SELECT name,email,phone,type,details,received FROM inquiries ORDER BY received DESC,id DESC LIMIT 20 OFFSET ?').all((number-1)*20);
      const cards = rows.map(r=>`<article><small>${escape(r.received)} UTC</small><h2>${escape(r.name)}</h2><p>${escape(r.email)}<br>${escape(r.phone)}</p><strong>${escape(r.type)}</strong><p class="details">${escape(r.details)}</p></article>`).join('');
      return page(res,200,'Project inquiries',`<p>${address} · ${total} inquiries</p><form class="logout" method="post" action="/admin/logout"><button>Sign out</button></form>${cards || '<p>No inquiries yet.</p>'}<nav>${number>1 ? '<a href="?page='+(number-1)+'">Previous</a>' : ''}${number<last ? '<a href="?page='+(number+1)+'">Next</a>' : ''}</nav>`);
    }
    if (req.method!=='POST' || !['/admin/code','/admin/verify','/admin/logout'].includes(url.pathname)) return page(res,404,'Page unavailable','');
    if (!origins.has(req.headers.origin)) return page(res,403,'Request unavailable','');
    if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return page(res,415,'Request unavailable','');
    let bytes=0; const chunks=[];
    for await(const part of req) {
      bytes+=part.length;
      if (bytes>1024) return page(res,413,'Request too large','');
      chunks.push(part);
    }
    const body=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    if (url.pathname==='/admin/logout') {
      db.prepare('DELETE FROM admin_sessions WHERE token=?').run(session);
      res.setHeader('Set-Cookie',cookie('session','',0));
      return redirect(res);
    }
    if (url.pathname==='/admin/code') {
      const generic='<p>If this address is authorized, check its inbox for a sign-in code.</p>';
      if (body.get('email')?.trim().toLowerCase()!==address) return page(res,200,'Studio sign-in',generic+verify);
      db.prepare('DELETE FROM admin_mail_limits WHERE issued<=?').run(now-60*minute);
      const freq=db.prepare('SELECT MAX(issued) AS latest, COUNT(*) AS n FROM admin_mail_limits').get();
      if (freq.latest>now-minute || freq.n>=6) return page(res,429,'Studio sign-in','<p>Please wait before requesting another code.</p>'+login);
      const raw=randomBytes(32).toString('hex');
      const key=digest(raw);
      const code=String(randomInt(100_000_000)).padStart(8,'0');
      db.prepare('INSERT INTO admin_mail_limits VALUES (?)').run(now);
      db.prepare('INSERT INTO admin_codes(ticket,proof,issued) VALUES (?,?,?)').run(key,proof(key,code),now);
      try {await deliver(code);} catch {
        db.prepare('DELETE FROM admin_codes WHERE ticket=?').run(key);
        return page(res,503,'Studio sign-in','<p>Sign-in email is currently unavailable. Contact the site operator.</p>'+login);
      }
      res.setHeader('Set-Cookie',cookie('ticket',raw,600));
      return page(res,200,'Studio sign-in',generic+verify+'<a href="/admin?new">Request a new code</a>');
    }
    const row=db.prepare('SELECT proof,tries FROM admin_codes WHERE ticket=?').get(ticket);
    const code=body.get('code') || '';
    if (row && row.tries<5) {
      db.prepare('UPDATE admin_codes SET tries=tries+1 WHERE ticket=?').run(ticket);
      if (/^\d{8}$/.test(code) && timingSafeEqual(Buffer.from(row.proof,'hex'),Buffer.from(proof(ticket,code),'hex'))) {
        const raw=randomBytes(32).toString('hex');
        db.exec('BEGIN IMMEDIATE');
        try {
          const consumed=db.prepare('DELETE FROM admin_codes WHERE ticket=?').run(ticket);
          if (!consumed.changes) throw Error('Code already used');
          db.prepare('INSERT INTO admin_sessions VALUES (?,?)').run(digest(raw),now+60*minute);
          db.exec('COMMIT');
        } catch(error) {db.exec('ROLLBACK');throw error;}
        res.setHeader('Set-Cookie',[cookie('ticket','',0),cookie('session',raw,3600)]);
        return redirect(res);
      }
    }
    return page(res,401,'Studio sign-in','<p>Invalid or expired code.</p>'+verify+'<a href="/admin?new">Request a new code</a>');
  };
}

