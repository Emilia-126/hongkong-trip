const COOKIE_NAME = '__Host-hk_access';
const SESSION_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
const MAX_FAILED_ATTEMPTS = 5;
const ACCESS_LOG_TTL_SECONDS = 30 * 24 * 60 * 60;
const encoder = new TextEncoder();

function base64Url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function createSession(secret) {
  const expiresAt = Date.now() + SESSION_MS;
  const payload = String(expiresAt);
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${base64Url(signature)}`;
}

async function isValidSession(request, secret) {
  if (!secret) return false;
  const cookieHeader = request.headers.get('Cookie') || '';
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return false;
  const token = cookie.slice(COOKIE_NAME.length + 1);
  const separator = token.indexOf('.');
  if (separator < 1) return false;
  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  try {
    return await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64Url(signature), encoder.encode(payload));
  } catch {
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function loginPage(message = '') {
  const body = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f3f6f7"><title>輸入通關密語｜2027香港遊</title><style>
    *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f3f6f7;color:#253638;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans TC","Microsoft JhengHei",sans-serif}.card{width:min(100%,390px);padding:32px 26px;background:#fffdfb;border:1px solid #d9e3e5;border-radius:20px;box-shadow:0 18px 50px #294f4518}p.kicker{margin:0 0 8px;color:#34785d;font-size:11px;letter-spacing:.14em;font-weight:700}h1{margin:0;font-size:26px;line-height:1.4}p.hint{margin:8px 0 22px;color:#718084;font-size:13px}label{display:block;margin-bottom:7px;font-size:12px;font-weight:700}input{width:100%;height:50px;padding:0 14px;border:1px solid #cbd8d8;border-radius:10px;background:white;font-size:20px;letter-spacing:.3em;text-align:center}input:focus{outline:3px solid #34785d36;border-color:#34785d}button{width:100%;min-height:48px;margin-top:15px;border:0;border-radius:10px;background:#294f45;color:white;font-size:15px;font-weight:700;cursor:pointer}.error{min-height:22px;margin:12px 0 0;color:#9f4b4c;font-size:12px;text-align:center}</style></head><body><main class="card"><p class="kicker">2027 HONG KONG TRIP</p><h1>輸入通關密語</h1><p class="hint">通過驗證後即可查看行程首頁。</p><form method="post" action="/__auth/login"><label for="access-code">通關密語</label><input id="access-code" name="code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="16" autocomplete="current-password" required autofocus><button type="submit">進入行程</button><p class="error" role="alert">${escapeHtml(message)}</p></form></main></body></html>`;
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin'
    }
  });
}

function redirectWithCookie(location, cookieValue, maxAge) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE_NAME}=${cookieValue}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    }
  });
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function taipeiLoginTime() {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).format(new Date()).replace(' ', 'T');
  return `${local}+08:00`;
}

function constantTimeEqual(left, right) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    difference |= (a[index] || 0) ^ (b[index] || 0);
  }
  return difference === 0;
}

function sameOrigin(request) {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('Origin');
  if (origin && origin !== 'null') {
    try {
      return new URL(origin).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  // Some browser or preview flows send an opaque Origin on a form POST. In
  // that case, accept only a Referer from the same origin; otherwise stay blocked.
  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      if (new URL(referer).origin === expectedOrigin) return true;
    } catch {
      // Fall through to the browser's Fetch Metadata signal.
    }
  }
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

async function getAttemptState(kv, key) {
  const stored = await kv.get(key);
  if (!stored) return { count: 0 };
  try { return JSON.parse(stored); } catch { return { count: 0 }; }
}

async function protectLogin(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  if (request.method === 'GET') {
    if (await isValidSession(request, env.SESSION_HMAC_SECRET)) {
      return Response.redirect(new URL('/', request.url), 303);
    }
    return loginPage();
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, POST' } });
  if (!sameOrigin(request)) return new Response('Forbidden', { status: 403 });
  if (!env.ACCESS_CODE || !env.SESSION_HMAC_SECRET || !env.HK_GATE_KV) {
    return new Response('Access gate is not configured.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return new Response('Unable to verify connection address.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const attemptKey = `attempt:${await sha256Hex(ip)}`;
  let attemptState;
  try {
    attemptState = await getAttemptState(env.HK_GATE_KV, attemptKey);
  } catch {
    return new Response('Access service is temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (attemptState.count >= MAX_FAILED_ATTEMPTS) return loginPage('輸入次數過多，請稍後再試。');

  let suppliedCode = '';
  try {
    const form = await request.formData();
    suppliedCode = String(form.get('code') || '').slice(0, 32);
  } catch {
    return loginPage('請重新輸入通關密語。');
  }

  if (!constantTimeEqual(suppliedCode, env.ACCESS_CODE)) {
    try {
      await env.HK_GATE_KV.put(attemptKey, JSON.stringify({ count: attemptState.count + 1 }), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS });
    } catch {
      return new Response('Access service is temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
    return loginPage('通關密語不正確。');
  }

  const loginTime = taipeiLoginTime();
  try {
    await env.HK_GATE_KV.delete(attemptKey);
    await env.HK_GATE_KV.put(`access:${crypto.randomUUID()}`, JSON.stringify({ sourceIp: ip, loginTime }), { expirationTtl: ACCESS_LOG_TTL_SECONDS });
  } catch {
    return new Response('無法保存登入紀錄，請稍後再試。', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const session = await createSession(env.SESSION_HMAC_SECRET);
  return redirectWithCookie('/', session, Math.floor(SESSION_MS / 1000));
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (url.pathname === '/__auth/login') return protectLogin(context);
  if (url.pathname === '/__auth/logout') {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    if (!sameOrigin(request)) return new Response('Forbidden', { status: 403 });
    return redirectWithCookie('/', '', 0);
  }

  if (!(await isValidSession(request, env.SESSION_HMAC_SECRET))) return loginPage();

  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
