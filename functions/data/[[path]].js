// NOT ACTIVE on GitHub Pages. For Cloudflare Pages, with "lockLibrary": true in settings.json.
// Serves the law library files only to people who are signed in.
// Checks the Supabase access token on every request before the file is sent.
import settings from '../../settings.json';

const ISS = settings.supabaseUrl + '/auth/v1';
let keys = null, keysAt = 0;
const dec = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(dec(s)));
const ALG = { ES256: [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' }], RS256: [{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, { name: 'RSASSA-PKCS1-v1_5' }] };

async function getKey(kid) {
  const old = Date.now() - keysAt > 600000, has = keys && keys.find(k => k.kid === kid);
  if (!has ? Date.now() - keysAt > 30000 : old) {
    const r = await fetch(ISS + '/.well-known/jwks.json');
    if (r.ok) { keys = (await r.json()).keys || []; keysAt = Date.now(); }
  }
  return keys && keys.find(k => k.kid === kid);
}

async function allowed(token) {
  try {
    const [h, p, s] = token.split('.'); if (!s) return false;
    const head = json(h), body = json(p), now = Date.now() / 1000;
    if (body.iss !== ISS || body.aud !== 'authenticated' || body.role !== 'authenticated' || body.is_anonymous || !(body.exp > now)) return false;
    if (ALG[head.alg]) {
      const jwk = await getKey(head.kid); if (!jwk || jwk.alg !== head.alg) return false;
      const key = await crypto.subtle.importKey('jwk', jwk, ALG[head.alg][0], false, ['verify']);
      return await crypto.subtle.verify(ALG[head.alg][1], key, dec(s), new TextEncoder().encode(h + '.' + p));
    }
    // Older projects sign with a shared secret, so ask Supabase to check the token instead.
    if (head.alg !== 'HS256') return false;
    const r = await fetch(ISS + '/user', { headers: { apikey: settings.supabaseKey, Authorization: 'Bearer ' + token } });
    return r.ok;
  } catch (e) { return false; }
}

const no = (status, text) => new Response(text, { status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });

export async function onRequest({ request, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return no(405, 'Not allowed');
  if (!settings.supabaseUrl) return no(503, 'Accounts are not connected yet');
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!token || !(await allowed(token))) return no(401, 'Sign in first');
  const res = await next(), out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, max-age=3600'); out.headers.set('Vary', 'Authorization'); out.headers.set('X-Content-Type-Options', 'nosniff');
  return out;
}
