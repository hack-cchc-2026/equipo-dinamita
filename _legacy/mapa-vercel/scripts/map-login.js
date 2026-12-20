const {createHmac, timingSafeEqual} = require('node:crypto');

function login(failed) {
  return `<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Acceso · Equipo Dinamita</title><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f4ec;color:#152e29;font:16px system-ui;display:grid;min-height:100svh;place-items:center;padding:20px}
main{width:min(100%,390px);background:white;border:1px solid #d7ddd9;border-radius:18px;padding:clamp(22px,6vw,36px)}
small{font-weight:800;letter-spacing:.1em;color:#246753}h1{font-size:28px;margin:12px 0 28px}
input,button{font:inherit;border-radius:9px;width:100%;padding:14px;margin-top:9px;border:1px solid #8eaaa2}
button{background:#154d40;color:white;font-weight:700;margin-top:18px;cursor:pointer}
p{font-size:14px;color:#546960;margin-bottom:0}[role=alert]{color:#a12d15}
</style><main><small>EQUIPO DINAMITA</small><h1>Acceso al mapa</h1>
<form method="post"><label>Clave del equipo<input type="password" name="pass" required autocomplete="current-password" autofocus></label>
${failed ? '<p role="alert">Clave incorrecta. Inténtalo de nuevo.</p>' : ''}
<button>Entrar</button></form><p>El acceso dura hasta 12 horas en este navegador.</p></main></html>`;
}

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const {MAPA_ACCESS_PASS: pass, MAPA_SESSION_KEY: key} = process.env;
  if (!pass || !key) return res.status(503).end('Acceso no configurado');
  const mac = value => createHmac('sha256', key).update(value).digest();
  const sign = expiry => mac(JSON.stringify([pass, expiry])).toString('hex');
  if (req.method === 'POST') {
    const input = req.body?.pass;
    if (typeof input !== 'string' || !timingSafeEqual(mac(input), mac(pass))) {
      return res.status(401).end(login(true));
    }
    const expiry = String(Date.now() + 12 * 3600000);
    res.setHeader('Set-Cookie', `__Host-mapa=${expiry}.${sign(expiry)}; Path=/; Secure; HttpOnly; SameSite=Lax`);
    res.setHeader('Location', '/');
    return res.status(303).end();
  }
  const [, expiry, signature] = /(?:^|; *)__Host-mapa=(\d{13})\.([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '') || [];
  if (Number(expiry) > Date.now() && timingSafeEqual(Buffer.from(signature), Buffer.from(sign(expiry)))) {
    return res.end(mapHtml);
  }
  return res.end(login(false));
};
