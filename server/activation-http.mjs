import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest();
const MAX_BODY = 4096;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class RequestError extends Error {
  constructor(status) { super('Invalid request'); this.status = status; }
}
async function readJson(req) {
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw new RequestError(415);
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new RequestError(413);
    chunks.push(chunk);
  }
  let parsed;
  try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new RequestError(400); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new RequestError(400);
  return parsed;
}
function onlyField(body, key) {
  if (Object.keys(body).length !== 1 || typeof body[key] !== 'string') throw new RequestError(400);
  return body[key];
}

// Local development API. Production deployment requires TLS, proxy coordination,
// distributed abuse controls and a final admin authentication review.
export function createActivationServer(core, { adminSecret, origin, secureCookies = true, rateWindowMs = 60000, activationLimit = 20, adminLimit = 30, sessionLimit = 120, perSessionLimit = 12, maxSessionBuckets = 10000, clock = Date.now, offlineGrantSigner, backupOverview } = {}) {
  if (typeof adminSecret !== 'string' || adminSecret.length < 43) throw new Error('Missing strong administrator secret');
  if (typeof origin !== 'string' || new URL(origin).origin !== origin) throw new Error('Invalid configured origin');
  if (secureCookies && !origin.startsWith('https://')) throw new Error('HTTPS origin required');
  for (const n of [rateWindowMs, activationLimit, adminLimit, sessionLimit, perSessionLimit, maxSessionBuckets]) {
    if (!Number.isSafeInteger(n) || n < 1) throw new Error('Invalid rate limit configuration');
  }
  // Bounded process-wide buckets; do not trust client-supplied forwarded IP headers.
  // Proxy-level per-client limits are required before public deployment.
  const buckets = new Map();
  const sessionBuckets = new Map();
  let nextSweep = 0;
  function consumeSession(session) {
    const now = clock();
    if (now >= nextSweep) {
      for (const [key, bucket] of sessionBuckets) if (bucket.until <= now) sessionBuckets.delete(key);
      nextSweep = now + rateWindowMs;
    }
    const key = hash(session).toString('hex');
    let bucket = sessionBuckets.get(key);
    if (!bucket || now >= bucket.until) {
      if (!bucket && sessionBuckets.size >= maxSessionBuckets) return Math.max(1, Math.ceil(rateWindowMs / 1000));
      bucket = {count:0, until:now+rateWindowMs};
      sessionBuckets.set(key,bucket);
    }
    if (bucket.count >= perSessionLimit) return Math.max(1,Math.ceil((bucket.until-now)/1000));
    bucket.count++;
    return 0;
  }
  function consume(key, limit) {
    const now = clock();
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.until) {
      bucket = { count: 0, until: now + rateWindowMs };
      buckets.set(key, bucket);
    }
    if (bucket.count >= limit) return Math.max(1, Math.ceil((bucket.until - now) / 1000));
    bucket.count++;
    return 0;
  }
  if (offlineGrantSigner !== undefined && typeof offlineGrantSigner !== 'function') throw new Error('Invalid offline grant signer');
  const expected = hash('Bearer ' + adminSecret);
  const cookieName = secureCookies ? '__Host-labbb_session' : 'labbb_session_dev';
  const cookie = (session, maxAge) => cookieName + '=' + session + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secureCookies ? '; Secure' : '');
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', ...headers });
    res.end(JSON.stringify(body));
  };
  const server = createServer({ maxHeaderSize:8192, requestTimeout:10000, headersTimeout:5000 }, async (req,res) => {
    try {
      const path = req.url;
      if (req.method !== 'POST') return send(res,405,{error:'Solicitud no permitida'},{Allow:'POST'});
      const admin = ['/api/admin/issue','/api/admin/revoke','/api/admin/list','/api/admin/recover','/api/admin/backup-status'].includes(path);
      const category = admin ? 'admin' : path === '/api/activate' ? 'activate' : path === '/api/session' ? 'session' : null;
      if (category && category !== 'session') {
        const retry = consume(category, admin ? adminLimit : category === 'activate' ? activationLimit : sessionLimit);
        if (retry) return send(res,429,{error:'Demasiadas solicitudes. Intentá nuevamente más tarde.'},{'Retry-After':String(retry)});
      }
      if (admin) {
        if (req.headers.origin && req.headers.origin !== origin) return send(res,403,{error:'Solicitud no permitida'});
        if (!timingSafeEqual(hash(req.headers.authorization || ''),expected)) return send(res,401,{error:'Acceso no autorizado'});
      } else if (req.headers.origin !== origin) return send(res,403,{error:'Solicitud no permitida'});
      if (path === '/api/admin/backup-status') {
        const body=await readJson(req);
        if(Object.keys(body).length) throw new RequestError(400);
        if(typeof backupOverview!=='function') return send(res,200,{configured:false});
        return send(res,200,{configured:true,...backupOverview()});
      }
      if (path === '/api/admin/list') {
        const body = await readJson(req);
        if (Object.keys(body).some(key => key !== 'limit' && key !== 'offset')) throw new RequestError(400);
        const limit = body.limit ?? 50;
        const offset = body.offset ?? 0;
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new RequestError(400);
        return send(res,200,{licenses:core.listLicenses(limit,offset)});
      }
      if (path === '/api/admin/issue') {
        const reference = onlyField(await readJson(req),'paymentReference');
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(reference)) throw new RequestError(400);
        try {
          const issued = core.issueVerifiedPurchase(reference);
          return send(res,201,issued);
        } catch (error) {
          if (error?.code === 'ERR_SQLITE_ERROR' && error?.errcode === 2067 && String(error.message).includes('licenses.payment_reference')) {
            return send(res,409,{error:'Esta referencia de pago ya tiene una licencia registrada.'});
          }
          throw error;
        }
      }
      if (path === '/api/admin/recover') {
        const body = await readJson(req);
        if (Object.keys(body).length !== 2 || typeof body.id !== 'string' || !uuid.test(body.id) || body.verifiedOriginalBuyer !== true) throw new RequestError(400);
        const recovered = core.recoverVerifiedPurchase(body.id);
        return recovered ? send(res,200,recovered) : send(res,409,{error:'Licencia no disponible para recuperación'});
      }
      if (path === '/api/admin/revoke') {
        const id = onlyField(await readJson(req),'id');
        if (!uuid.test(id)) throw new RequestError(400);
        core.revoke(id);
        return send(res,200,{ok:true});
      }
      if (path === '/api/activate') {
        const code = onlyField(await readJson(req),'code');
        const session = core.redeem(code);
        if (!session) return send(res,401,{error:'Código inválido o no disponible'});
        const maxAge = Math.max(0,Math.floor((session.expires-Date.now())/1000));
        return send(res,200,{expires:session.expires},{'Set-Cookie':cookie(session.session,maxAge)});
      }
      if (path === '/api/session') {
        const cookies = (req.headers.cookie || '').split(';').map(x=>x.trim());
        const matches = cookies.filter(x=>x.startsWith(cookieName+'='));
        const session = matches.length === 1 ? matches[0].slice(cookieName.length+1) : '';
        if (!/^[A-Za-z0-9_-]{43}$/.test(session)) return send(res,401,{active:false});
        // Unauthenticated tokens cannot allocate a buyer bucket or consume buyer capacity.
        // A reverse proxy must separately limit unauthenticated lookups in production.
        if (!core.verify(session)) return send(res,401,{active:false});
        const perRetry = consumeSession(session);
        if (perRetry) return send(res,429,{error:'Demasiadas solicitudes.'},{'Retry-After':String(perRetry)});
        const retry = consume('session',sessionLimit);
        if (retry) return send(res,429,{error:'Demasiadas solicitudes.'},{'Retry-After':String(retry)});
        const renewed = core.renew(session);
        if (!renewed) return send(res,401,{active:false});
        const maxAge = Math.max(0,Math.floor((renewed.expires-Date.now())/1000));
        const body = {active:true};
        // Optional grace must not interrupt legitimate online access if signing fails.
        if (offlineGrantSigner) {
          try { body.offlineGrant = offlineGrantSigner(renewed.expires); } catch { /* fail closed for offline only */ }
        }
        return send(res,200,body,{'Set-Cookie':cookie(session,maxAge)});
      }
      return send(res,404,{error:'Recurso no encontrado'});
    } catch(error) {
      if (res.destroyed || res.headersSent) return;
      if (error instanceof RequestError) return send(res,error.status,{error:'Solicitud inválida'});
      // Do not log request bodies, activation codes, session cookies or secrets.
      return send(res,500,{error:'No se pudo completar la operación'});
    }
  });
  server.maxHeadersCount = 50;
  return server;
}
