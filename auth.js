'use strict';
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'baicbm_session';
const OAUTH_COOKIE = 'baicbm_oauth_state';

if (ADMIN_PASSWORD.length < 12) {
  console.error('[AUTH] Set ADMIN_PASSWORD (at least 12 characters) before starting.');
  process.exit(1);
}

const hmac = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
const safeEqual = (a, b) => {
  const aa = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
};
const stampOf = secretValue => hmac('stamp:' + secretValue).slice(0, 16);

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + (await scrypt(pw, salt, 64)).toString('hex');
}
async function checkPassword(pw, stored) {
  const [salt, hex] = String(stored || '').split(':');
  if (!salt || !hex) return false;
  const actual = await scrypt(pw, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

const buckets = new Map();
function hit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset <= now) buckets.set(key, (b = { count: 0, reset: now + windowMs }));
  b.count++;
  return b.count > max ? Math.ceil((b.reset - now) / 1000) : 0;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
}, 60000).unref();

function limit(name, max, windowMs) {
  return (req, res, next) => {
    const wait = hit(name + ':' + (req.user ? req.user.id : req.ip), max, windowMs);
    if (!wait) return next();
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ ok: false, error: 'ស្នើសុំញឹកពេក សូមរង់ចាំ ' + wait + ' វិនាទី' });
  };
}

function setCookie(req, res, name, value, maxAgeMs, sameSite = 'Strict') {
  const secure = req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', name + '=' + value + '; Path=/; HttpOnly; SameSite=' + sameSite + '; Max-Age=' + Math.floor(maxAgeMs / 1000) + secure);
}
function clearCookie(req, res, name, sameSite = 'Strict') {
  setCookie(req, res, name, '', 0, sameSite);
}
function readCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)];
  }));
}
function issue(req, res, user, secretValue) {
  const body = Buffer.from(JSON.stringify({ id: user.id, s: stampOf(secretValue), exp: Date.now() + SESSION_MS })).toString('base64url');
  setCookie(req, res, COOKIE, body + '.' + hmac(body), SESSION_MS);
}
function readSession(req) {
  const token = readCookies(req)[COOKIE] || '';
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, hmac(body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch (_) { return null; }
}
function googleRedirectUri(req) {
  return process.env.GOOGLE_REDIRECT_URI || (req.secure ? 'https://' : 'http://') + req.get('host') + '/auth/google/callback';
}

module.exports = function createAuth(getPool) {
  async function loadUser(req) {
    const s = readSession(req);
    if (!s) return null;
    if (s.id === 0) return s.s === stampOf(ADMIN_PASSWORD) ? { id: 0, username: 'admin', admin: true } : null;
    const pool = getPool();
    if (!pool) return null;
    const r = await pool.query('SELECT id, username, email, display_name, pass_hash, google_sub FROM baicbm_users WHERE id = $1', [s.id]);
    const u = r.rows[0];
    const secretValue = u && (u.pass_hash || u.google_sub);
    return u && secretValue && s.s === stampOf(secretValue)
      ? { id: u.id, username: u.username, email: u.email, displayName: u.display_name || u.username, admin: false }
      : null;
  }

  async function login(req, res) {
    const identity = String(req.body?.email || req.body?.username || '').trim().toLowerCase().slice(0, 254);
    const password = String(req.body?.password || '').slice(0, 200);
    const wait = hit('login-ip:' + req.ip, 10, 15 * 60 * 1000) || hit('login-user:' + req.ip + ':' + identity, 5, 15 * 60 * 1000);
    if (wait) {
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({ ok: false, error: 'ព្យាយាមច្រើនពេក សូមរង់ចាំ ' + Math.ceil(wait / 60) + ' នាទី' });
    }
    try {
      const pool = getPool();
      if (identity === 'admin' && safeEqual(password, ADMIN_PASSWORD)) {
        issue(req, res, { id: 0 }, ADMIN_PASSWORD);
        return res.json({ ok: true });
      }
      if (pool) {
        const r = await pool.query('SELECT id, pass_hash FROM baicbm_users WHERE lower(username) = $1 OR lower(email) = $1 LIMIT 1', [identity]);
        const u = r.rows[0];
        const good = await checkPassword(password, u ? u.pass_hash : '00:00');
        if (u && good) {
          issue(req, res, u, u.pass_hash);
          return res.json({ ok: true });
        }
      }
      res.status(401).json({ ok: false, error: 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ' });
    } catch (err) {
      console.error('[AUTH]', err.message);
      res.status(500).json({ ok: false, error: 'មិនអាចចូលបានទេ សូមព្យាយាមម្តងទៀត' });
    }
  }

  async function register(req, res) {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const password = String(req.body?.password || '');
    const wait = hit('register:' + req.ip, 5, 60 * 60 * 1000);
    if (wait) return res.status(429).json({ ok: false, error: 'សូមរង់ចាំមុនពេលបង្កើតគណនីម្ដងទៀត' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលអ៊ីមែលឱ្យបានត្រឹមត្រូវ' });
    if (password.length < 8 || password.length > 200)
      return res.status(400).json({ ok: false, error: 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច 8 តួ' });
    if (!name) return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលឈ្មោះរបស់អ្នក' });
    const pool = getPool();
    if (!pool) return res.status(503).json({ ok: false, error: 'Database មិនទាន់រួចរាល់' });
    try {
      const passHash = await hashPassword(password);
      const username = 'user_' + crypto.randomBytes(6).toString('hex');
      const r = await pool.query(
        'INSERT INTO baicbm_users (username, pass_hash, email, display_name) VALUES ($1, $2, $3, $4) RETURNING id, username, email, display_name, pass_hash',
        [username, passHash, email, name]
      );
      issue(req, res, r.rows[0], passHash);
      res.status(201).json({ ok: true });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ ok: false, error: 'អ៊ីមែលនេះមានគណនីរួចហើយ សូមចូលគណនីវិញ' });
      console.error('[AUTH] Registration:', err.message);
      res.status(500).json({ ok: false, error: 'មិនអាចបង្កើតគណនីបានទេ' });
    }
  }

  function googleStart(req, res) {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)
      return res.status(503).send('Google Sign-In មិនទាន់បានកំណត់នៅលើ Server ទេ។');
    const state = crypto.randomBytes(24).toString('base64url');
    setCookie(req, res, OAUTH_COOKIE, state + '.' + hmac('oauth:' + state), 10 * 60 * 1000, 'Lax');
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: googleRedirectUri(req),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account'
    });
    res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
  }

  async function googleCallback(req, res) {
    const cookies = readCookies(req);
    const state = String(req.query.state || '');
    const [savedState, signature] = String(cookies[OAUTH_COOKIE] || '').split('.');
    clearCookie(req, res, OAUTH_COOKIE, 'Lax');
    if (!state || !savedState || !signature || !safeEqual(state, savedState) || !safeEqual(signature, hmac('oauth:' + savedState)))
      return res.redirect('/login?error=google_state');
    if (req.query.error || !req.query.code || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)
      return res.redirect('/login?error=google_denied');
    try {
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(req.query.code),
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: googleRedirectUri(req),
          grant_type: 'authorization_code'
        })
      });
      const tokens = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokens.id_token) {
        const providerError = typeof tokens.error === 'string' ? tokens.error.slice(0, 100) : 'unknown_error';
        const providerDescription = typeof tokens.error_description === 'string'
          ? tokens.error_description.slice(0, 240)
          : 'No error description returned';
        console.error('[GOOGLE_OAUTH] Token endpoint rejected exchange', {
          status: tokenResponse.status,
          error: providerError,
          error_description: providerDescription
        });
        throw new Error('Google token exchange failed');
      }
      const verifyResponse = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(tokens.id_token));
      const profile = await verifyResponse.json();
      if (!verifyResponse.ok || profile.aud !== process.env.GOOGLE_CLIENT_ID ||
          !['accounts.google.com', 'https://accounts.google.com'].includes(profile.iss) ||
          profile.email_verified !== 'true' || !profile.sub || !profile.email ||
          !Number.isFinite(Number(profile.exp)) || Number(profile.exp) * 1000 <= Date.now())
        throw new Error('Google identity verification failed');
      const email = String(profile.email).toLowerCase();
      const pool = getPool();
      if (!pool) throw new Error('Database unavailable');
      let result = await pool.query('SELECT id, username, pass_hash, google_sub FROM baicbm_users WHERE lower(email) = $1 OR google_sub = $2 LIMIT 1', [email, profile.sub]);
      let user = result.rows[0];
      if (user) {
        if (user.google_sub && user.google_sub !== profile.sub) throw new Error('Google account mismatch');
        await pool.query('UPDATE baicbm_users SET google_sub = $1, email = $2, display_name = COALESCE(NULLIF(display_name, \'\'), $3) WHERE id = $4', [profile.sub, email, String(profile.name || email).slice(0, 80), user.id]);
        user.google_sub = profile.sub;
      } else {
        const username = 'google_' + crypto.randomBytes(6).toString('hex');
        result = await pool.query(
          'INSERT INTO baicbm_users (username, pass_hash, email, display_name, google_sub) VALUES ($1, NULL, $2, $3, $4) RETURNING id, username, pass_hash, google_sub',
          [username, email, String(profile.name || email).slice(0, 80), profile.sub]
        );
        user = result.rows[0];
      }
      issue(req, res, user, user.pass_hash || user.google_sub);
      res.redirect('/');
    } catch (err) {
      console.error('[AUTH] Google sign-in:', err.message);
      res.redirect('/login?error=google_failed');
    }
  }

  return {
    login, register, googleStart, googleCallback,
    logout: (req, res) => { clearCookie(req, res, COOKIE); res.json({ ok: true }); },
    loadUser, hashPassword, limit,
    requireAdmin: (req, res, next) => req.user.admin ? next() : res.status(403).json({ ok: false, error: 'សម្រាប់ Admin ប៉ុណ្ណោះ' })
  };
};
