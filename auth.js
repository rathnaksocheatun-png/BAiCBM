'use strict';
// Login sessions, user management and rate limiting. Uses only Node built-ins.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'baicbm_session';

if (ADMIN_PASSWORD.length < 12) {
  console.error('[AUTH] Set ADMIN_PASSWORD (at least 12 characters) before starting.');
  process.exit(1);
}

const hmac = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
const safeEqual = (a, b) => crypto.timingSafeEqual(Buffer.from(hmac(a)), Buffer.from(hmac(b)));

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(pw, salt, 64)).toString('hex')}`;
}
async function checkPassword(pw, stored) {
  const [salt, hex] = String(stored).split(':');
  const actual = await scrypt(pw, salt, 64);
  const expected = Buffer.from(hex || '', 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// ---------- rate limiting (in memory: resets on restart, single instance) ----------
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

// Read-only view of a user's bucket (does not count as a request).
function peek(name, userId, max) {
  const b = buckets.get(`${name}:${userId}`);
  const live = b && b.reset > Date.now();
  const used = live ? Math.min(b.count, max) : 0;
  return { max, used, remaining: max - used, resetSec: live ? Math.ceil((b.reset - Date.now()) / 1000) : 0 };
}

function limit(name, max, windowMs) {
  return (req, res, next) => {
    const wait = hit(`${name}:${req.user ? req.user.id : req.ip}`, max, windowMs);
    if (!wait) return next();
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ ok: false, error: `ស្នើសុំញឹកពេក សូមរង់ចាំ ${wait} វិនាទី` });
  };
}

// ---------- session cookie ----------
function setCookie(req, res, value, maxAgeMs) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure}`);
}
// "stamp" ties a session to the current password, so changing it ends old sessions.
const stampOf = secretValue => hmac(`stamp:${secretValue}`).slice(0, 16);

function issue(req, res, user, secretValue) {
  const body = Buffer.from(JSON.stringify({ id: user.id, s: stampOf(secretValue), exp: Date.now() + SESSION_MS })).toString('base64url');
  setCookie(req, res, `${body}.${hmac(body)}`, SESSION_MS);
}

function readSession(req) {
  const found = String(req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  if (!found) return null;
  const [body, sig] = found.slice(COOKIE.length + 1).split('.');
  if (!body || !sig || !safeEqual(sig, hmac(body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch (_) { return null; }
}

module.exports = function createAuth(getPool) {
  async function loadUser(req) {
    const s = readSession(req);
    if (!s) return null;
    if (s.id === 0) return s.s === stampOf(ADMIN_PASSWORD) ? { id: 0, username: 'admin', admin: true } : null;
    const pool = getPool();
    if (!pool) return null;
    const r = await pool.query('SELECT id, username, pass_hash FROM baicbm_users WHERE id = $1', [s.id]);
    const u = r.rows[0];
    return u && s.s === stampOf(u.pass_hash) ? { id: u.id, username: u.username, admin: false } : null;
  }

  async function login(req, res) {
    const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 40);
    const password = String(req.body?.password || '').slice(0, 200);
    const WINDOW = 15 * 60 * 1000;
    const wait = hit(`login-ip:${req.ip}`, 10, WINDOW) || hit(`login-user:${req.ip}:${username}`, 5, WINDOW);
    if (wait) {
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({ ok: false, error: `ព្យាយាមច្រើនពេក សូមរង់ចាំ ${Math.ceil(wait / 60)} នាទី` });
    }
    try {
      if (username === 'admin') {
        if (safeEqual(password, ADMIN_PASSWORD)) {
          issue(req, res, { id: 0 }, ADMIN_PASSWORD);
          return res.json({ ok: true });
        }
      } else if (getPool()) {
        const r = await getPool().query('SELECT id, pass_hash FROM baicbm_users WHERE username = $1', [username]);
        const u = r.rows[0];
        // Hash even for unknown names so response time does not reveal which names exist.
        const good = await checkPassword(password, u ? u.pass_hash : '00:00');
        if (u && good) {
          issue(req, res, u, u.pass_hash);
          return res.json({ ok: true });
        }
      }
      res.status(401).json({ ok: false, error: 'ឈ្មោះអ្នកប្រើ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ' });
    } catch (err) {
      console.error('[AUTH]', err.message);
      res.status(500).json({ ok: false, error: 'មិនអាចចូលបានទេ សូមព្យាយាមម្តងទៀត' });
    }
  }

  return {
    login,
    logout: (req, res) => { setCookie(req, res, '', 0); res.json({ ok: true }); },
    loadUser,
    hashPassword,
    limit,
    peek,
    requireAdmin: (req, res, next) => req.user.admin ? next() : res.status(403).json({ ok: false, error: 'សម្រាប់ Admin ប៉ុណ្ណោះ' })
  };
};
