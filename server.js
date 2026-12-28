'use strict';
require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const createAuth = require('./auth');
const bakong = require('./services/bakong');

const app = express();
const PORT = Number(process.env.PORT || 3000);
// Temporary launch policy: all BAiCBM membership and Skill Marketplace access is free.
// External AI provider usage can still incur charges with the provider.
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();

app.set('trust proxy', 1); // Railway sits behind one proxy
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  // Block cross-site writes (in addition to the SameSite cookie).
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && origin.replace(/^https?:\/\//, '') !== req.headers.host) {
      return res.status(403).json({ ok: false, error: 'Cross-origin request blocked' });
    }
  }
  next();
});

// ==================== POSTGRESQL SETUP ====================
let pool = null;
let dbReady = false;
let dbLastError = '';

if (DATABASE_URL) {
  const isLocal = DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1');
  const isRailwayInternal = DATABASE_URL.includes('.railway.internal');
  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: isLocal || isRailwayInternal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000
  });
}

async function initDatabase() {
  if (!pool) {
    dbReady = false;
    dbLastError = 'DATABASE_URL not configured';
    return;
  }
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS baicbm_projects (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL DEFAULT 'Untitled Project',
        video_mode VARCHAR(40) NOT NULL DEFAULT 'slideshow',
        aspect VARCHAR(16) NOT NULL DEFAULT '9:16',
        voice VARCHAR(60) NOT NULL DEFAULT 'Maly',
        script_text TEXT NOT NULL DEFAULT '',
        wizard_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS baicbm_skills (
        id SERIAL PRIMARY KEY,
        platform VARCHAR(32) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS baicbm_users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(40) NOT NULL UNIQUE,
        email VARCHAR(254),
        name VARCHAR(80),
        pass_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS email VARCHAR(254);
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS name VARCHAR(80);
      CREATE UNIQUE INDEX IF NOT EXISTS baicbm_users_email_lower_unique ON baicbm_users (lower(email)) WHERE email IS NOT NULL;
      ALTER TABLE baicbm_projects ADD COLUMN IF NOT EXISTS owner_id INTEGER;
      ALTER TABLE baicbm_skills ADD COLUMN IF NOT EXISTS owner_id INTEGER;
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS membership_plan VARCHAR(40) NOT NULL DEFAULT 'free';
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS membership_status VARCHAR(20) NOT NULL DEFAULT 'active';
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS membership_expires_at TIMESTAMPTZ;
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      UPDATE baicbm_users SET membership_plan='free', membership_status='active', membership_expires_at=NULL;

      CREATE TABLE IF NOT EXISTS baicbm_marketplace_skills (
        id BIGSERIAL PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        platform VARCHAR(16) NOT NULL CHECK (platform IN ('claude','gemini')),
        title VARCHAR(160) NOT NULL, description TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
        price_minor BIGINT NOT NULL CHECK (price_minor > 0), currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','KHR')),
        content TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS baicbm_marketplace_platform_idx ON baicbm_marketplace_skills(platform,active,created_at DESC);
      CREATE TABLE IF NOT EXISTS baicbm_marketplace_purchases (
        id BIGSERIAL PRIMARY KEY, buyer_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        listing_id BIGINT NOT NULL REFERENCES baicbm_marketplace_skills(id) ON DELETE RESTRICT,
        seller_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        amount_minor BIGINT NOT NULL CHECK (amount_minor > 0), currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','KHR')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(buyer_id,listing_id)
      );
      CREATE INDEX IF NOT EXISTS baicbm_marketplace_purchases_buyer_idx ON baicbm_marketplace_purchases(buyer_id,created_at DESC);
      CREATE TABLE IF NOT EXISTS baicbm_payments (
        id BIGSERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        plan VARCHAR(40) NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency VARCHAR(8) NOT NULL DEFAULT 'USD',
        payment_method VARCHAR(40) NOT NULL,
        reference VARCHAR(120) NOT NULL,
        proof_url TEXT,
        period_days INTEGER NOT NULL CHECK (period_days BETWEEN 1 AND 730),
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
        reviewed_by INTEGER,
        reviewed_at TIMESTAMPTZ,
        review_note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS baicbm_payments_status_created_idx ON baicbm_payments (status, created_at DESC);

      CREATE TABLE IF NOT EXISTS baicbm_wallet_balances (
        user_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','KHR')),
        balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, currency)
      );
      CREATE TABLE IF NOT EXISTS baicbm_wallet_deposits (
        id BIGSERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
        currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','KHR')),
        qr_payload TEXT NOT NULL,
        qr_md5 VARCHAR(32) NOT NULL UNIQUE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','paid','expired','failed','review')),
        expires_at TIMESTAMPTZ NOT NULL,
        transaction_hash VARCHAR(128),
        from_account_id VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        paid_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS baicbm_wallet_deposits_pending_idx
        ON baicbm_wallet_deposits (status, expires_at);
      -- A single Bakong transaction must never fund more than one deposit.
      CREATE UNIQUE INDEX IF NOT EXISTS baicbm_wallet_deposits_tx_hash_unique
        ON baicbm_wallet_deposits (transaction_hash) WHERE transaction_hash IS NOT NULL;
      CREATE TABLE IF NOT EXISTS baicbm_wallet_transactions (
        id BIGSERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES baicbm_users(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL CHECK (type IN ('deposit','debit','adjustment')),
        amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
        currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','KHR')),
        reference_type VARCHAR(40) NOT NULL,
        reference_id BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (reference_type, reference_id)
      );
      CREATE INDEX IF NOT EXISTS baicbm_wallet_transactions_user_idx
        ON baicbm_wallet_transactions (user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS baicbm_activity_logs (
        id BIGSERIAL PRIMARY KEY,
        actor_user_id INTEGER,
        action VARCHAR(80) NOT NULL,
        target_user_id INTEGER,
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS baicbm_activity_created_idx ON baicbm_activity_logs (created_at DESC);

    `);
    dbReady = true;
    dbLastError = '';
    console.log('[DB] PostgreSQL connected & tables verified.');
  } catch (err) {
    dbReady = false;
    dbLastError = err.message || 'Database initialization failed';
    console.error('[DB] Connection error:', dbLastError);
  }
}

function requireDb(res) {
  if (!pool || !dbReady) {
    res.status(503).json({
      ok: false,
      error: 'Database is not connected yet. Add PostgreSQL on Railway and set DATABASE_URL.'
    });
    return false;
  }
  return true;
}

// ==================== LOGIN GATE ====================
const auth = createAuth(() => (dbReady ? pool : null));
const publicDir = path.join(__dirname, 'public');
const PUBLIC_FILES = { '/login': 'login.html', '/js/login.js': 'js/login.js', '/css/style.css': 'css/style.css' };

// Railway healthcheck: public, reveals nothing.
app.get('/healthz', (req, res) => res.json({ ok: true }));
app.get(Object.keys(PUBLIC_FILES), (req, res) => res.sendFile(path.join(publicDir, PUBLIC_FILES[req.path])));
app.post('/api/auth/login', auth.login);
app.post('/api/auth/register', auth.limit('register', 5, 60 * 60 * 1000), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const password = String(req.body?.password || '');
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  if (!emailOk) return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលអ៊ីមែលដែលត្រឹមត្រូវ' });
  if (name.length < 2) return res.status(400).json({ ok: false, error: 'ឈ្មោះត្រូវមានយ៉ាងតិច 2 តួ' });
  if (password.length < 8 || password.length > 200) return res.status(400).json({ ok: false, error: 'ពាក្យសម្ងាត់ត្រូវមាន 8-200 តួ' });
  if (!requireDb(res)) return;
  try {
    const exists = await pool.query('SELECT 1 FROM baicbm_users WHERE lower(email) = $1', [email]);
    if (exists.rowCount) return res.status(409).json({ ok: false, error: 'អ៊ីមែលនេះមានគណនីរួចហើយ' });
    const created = await auth.register(req, res, { email, name, password });
    if (!created.ok) return res.status(created.status).json({ ok: false, error: created.error });
    res.status(201).json({ ok: true });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ ok: false, error: 'អ៊ីមែលនេះមានគណនីរួចហើយ' });
    fail(res, err);
  }
});

// Everything registered after this line needs a valid session.
app.use(async (req, res, next) => {
  try {
    req.user = await auth.loadUser(req);
  } catch (err) {
    console.error('[AUTH]', err.message);
  }
  if (req.user) {
    res.setHeader('Cache-Control', 'no-store');
    return next();
  }
  if (req.path.toLowerCase().startsWith('/api')) return res.status(401).json({ ok: false, error: 'សូមចូលគណនីសិន' });
  res.redirect('/login');
});
app.get('/membership', (req, res) => res.sendFile(path.join(publicDir, 'membership.html')));
app.get('/admin', auth.requireAdmin, (req, res) => res.sendFile(path.join(publicDir, 'admin.html')));

app.use('/api', auth.limit('api', 120, 60 * 1000));
const AI_PER_MINUTE = 15;
const AI_PER_DAY = 200;
const aiLimits = [auth.limit('ai-min', AI_PER_MINUTE, 60 * 1000), auth.limit('ai-day', AI_PER_DAY, 24 * 60 * 60 * 1000)];
app.use(['/api/ai', '/api/tts'], aiLimits);

app.post('/api/auth/logout', auth.logout);
app.get('/api/usage', (req, res) => res.json({
  ok: true,
  minute: auth.peek('ai-min', req.user.id, AI_PER_MINUTE),
  day: auth.peek('ai-day', req.user.id, AI_PER_DAY)
}));
app.get('/api/auth/me', (req, res) => res.json({ ok: true, user: req.user }));

// Admin dashboard summary; all counts are computed from live PostgreSQL tables.
app.get('/api/admin/overview', auth.requireStaff, async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const [users, projects, skills, pendingPayments] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL \'7 days\')::int AS new_week FROM baicbm_users'),
      pool.query('SELECT COUNT(*)::int AS total FROM baicbm_projects'),
      pool.query('SELECT COUNT(*)::int AS total FROM baicbm_skills'),
      pool.query("SELECT COUNT(*)::int AS total FROM baicbm_payments WHERE status = 'pending'")
    ]);
    res.json({ ok: true, stats: { users: users.rows[0], projects: projects.rows[0].total, skills: skills.rows[0].total, pendingPayments: pendingPayments.rows[0].total } });
  } catch (err) { fail(res, err); }
});

// ==================== USER MANAGEMENT (admin only) ====================
app.get('/api/users', auth.requireStaff, async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const r = await pool.query('SELECT id, username, email, name, role, membership_plan, membership_status, membership_expires_at, created_at FROM baicbm_users ORDER BY id');
    res.json({ ok: true, items: r.rows, canManage: Boolean(req.user.admin) });
  } catch (err) { fail(res, err); }
});

// ==================== ADMIN OPERATIONS: ROLES, MEMBERSHIP, PAYMENTS & AUDIT ====================
async function writeActivity(actorId, action, targetUserId, details = {}) {
  try {
    await pool.query(
      'INSERT INTO baicbm_activity_logs (actor_user_id, action, target_user_id, details) VALUES ($1, $2, $3, $4)',
      [actorId || null, action, targetUserId || null, JSON.stringify(details)]
    );
  } catch (err) { console.error('[AUDIT]', err.message); }
}

app.patch('/api/users/:id/role', auth.requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  const role = String(req.body?.role || '').toLowerCase();
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok:false, error:'Invalid user id' });
  if (!['user','moderator','admin'].includes(role)) return res.status(400).json({ ok:false, error:'Invalid role' });
  try {
    const result = await pool.query(
      'UPDATE baicbm_users SET role = $1, updated_at = NOW() WHERE id = $2 RETURNING id, username, role',
      [role, id]
    );
    if (!result.rowCount) return res.status(404).json({ ok:false, error:'User not found' });
    await writeActivity(req.user.id, 'user.role.updated', id, { role });
    res.json({ ok:true, item:result.rows[0] });
  } catch (err) { fail(res, err); }
});

app.patch('/api/users/:id/membership', auth.requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  const plan = String(req.body?.plan || '').trim().toLowerCase();
  const status = String(req.body?.status || '').trim().toLowerCase();
  const days = Number(req.body?.period_days);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok:false, error:'Invalid user id' });
  if (!/^[a-z0-9_-]{2,40}$/.test(plan) || !['active','inactive','suspended'].includes(status) || !Number.isInteger(days) || days < 1 || days > 730) {
    return res.status(400).json({ ok:false, error:'Plan, status ឬរយៈពេលមិនត្រឹមត្រូវ' });
  }
  try {
    const result = await pool.query(
      `UPDATE baicbm_users
       SET membership_plan = $1, membership_status = $2,
           membership_expires_at = CASE WHEN $2 = 'active' THEN NOW() + ($3 * INTERVAL '1 day') ELSE NULL END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, membership_plan, membership_status, membership_expires_at`,
      [plan, status, days, id]
    );
    if (!result.rowCount) return res.status(404).json({ ok:false, error:'User not found' });
    await writeActivity(req.user.id, 'membership.manual.updated', id, { plan, status, period_days:days });
    res.json({ ok:true, item:result.rows[0] });
  } catch (err) { fail(res, err); }
});

app.post('/api/membership/payments', async (req, res) => {
  return res.status(409).json({ ok:false, free_mode:true, error:'BAiCBM Membership កំពុងប្រើ Free Mode។ មិនចាំបាច់ដាក់ស្នើ ឬបង់ប្រាក់ទេ។' });
  if (!requireDb(res)) return;
  const plan = String(req.body?.plan || '').trim().toLowerCase();
  const amount = Number(req.body?.amount_minor);
  const currency = String(req.body?.currency || 'USD').trim().toUpperCase();
  const method = String(req.body?.payment_method || '').trim().toLowerCase();
  const reference = String(req.body?.reference || '').trim().slice(0,120);
  const proof = String(req.body?.proof_url || '').trim();
  const days = Number(req.body?.period_days);
  if (!/^[a-z0-9_-]{2,40}$/.test(plan) || !Number.isSafeInteger(amount) || amount < 1 || amount > 100000000 ||
      !/^[A-Z]{3,8}$/.test(currency) || !/^[a-z0-9_-]{2,40}$/.test(method) ||
      reference.length < 3 || !Number.isInteger(days) || days < 1 || days > 730 ||
      (proof && !/^https:\/\//i.test(proof))) {
    return res.status(400).json({ ok:false, error:'ព័ត៌មានការទូទាត់មិនត្រឹមត្រូវ' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO baicbm_payments (user_id, plan, amount_minor, currency, payment_method, reference, proof_url, period_days) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status,created_at',
      [req.user.id, plan, amount, currency, method, reference, proof || null, days]
    );
    await writeActivity(req.user.id, 'payment.submitted', req.user.id, { payment_id:result.rows[0].id, plan, amount_minor:amount, currency });
    res.status(201).json({ ok:true, item:result.rows[0] });
  } catch (err) { fail(res, err); }
});

app.get('/api/admin/payments', auth.requireStaff, async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const result = await pool.query(
      `SELECT p.id, p.user_id, u.name, u.email, p.plan, p.amount_minor, p.currency,
              p.payment_method, p.reference, p.proof_url, p.period_days, p.status,
              p.review_note, p.created_at, p.reviewed_at
       FROM baicbm_payments p JOIN baicbm_users u ON u.id = p.user_id
       ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.created_at DESC LIMIT 200`
    );
    res.json({ ok:true, items:result.rows });
  } catch (err) { fail(res, err); }
});

app.patch('/api/admin/payments/:id', auth.requireStaff, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  const decision = String(req.body?.status || '').toLowerCase();
  const note = String(req.body?.note || '').trim().slice(0,500);
  if (!Number.isInteger(id) || id <= 0 || !['approved','rejected'].includes(decision)) {
    return res.status(400).json({ ok:false, error:'Invalid payment decision' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const payment = await client.query('SELECT * FROM baicbm_payments WHERE id = $1 FOR UPDATE', [id]);
    if (!payment.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ok:false,error:'Payment not found'}); }
    const p = payment.rows[0];
    if (p.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ok:false,error:'Payment has already been reviewed'}); }
    await client.query(
      'UPDATE baicbm_payments SET status=$1, reviewed_by=$2, reviewed_at=NOW(), review_note=$3 WHERE id=$4',
      [decision, req.user.id, note, id]
    );
    if (decision === 'approved') {
      await client.query(
        `UPDATE baicbm_users SET membership_plan=$1, membership_status='active',
         membership_expires_at=GREATEST(COALESCE(membership_expires_at,NOW()),NOW()) + ($2 * INTERVAL '1 day'),
         updated_at=NOW() WHERE id=$3`,
        [p.plan, p.period_days, p.user_id]
      );
    }
    await client.query(
      'INSERT INTO baicbm_activity_logs (actor_user_id, action, target_user_id, details) VALUES ($1,$2,$3,$4)',
      [req.user.id, 'payment.'+decision, p.user_id, JSON.stringify({payment_id:id, note})]
    );
    await client.query('COMMIT');
    res.json({ok:true,status:decision});
  } catch (err) {
    await client.query('ROLLBACK').catch(()=>{});
    fail(res,err);
  } finally { client.release(); }
});

app.get('/api/admin/activity', auth.requireStaff, async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const result = await pool.query(
      `SELECT l.id, l.action, l.target_user_id, l.details, l.created_at,
              COALESCE(a.email, a.username, 'System Admin') AS actor,
              COALESCE(t.email, t.username, '—') AS target
       FROM baicbm_activity_logs l
       LEFT JOIN baicbm_users a ON a.id = l.actor_user_id
       LEFT JOIN baicbm_users t ON t.id = l.target_user_id
       ORDER BY l.created_at DESC LIMIT 150`
    );
    res.json({ok:true,items:result.rows});
  } catch (err) { fail(res,err); }
});

app.post('/api/users', auth.requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^[a-z0-9_.-]{3,40}$/.test(username) || username === 'admin') {
    return res.status(400).json({ ok: false, error: 'ឈ្មោះត្រូវមាន 3-40 តួ (a-z, 0-9, _ . -)' });
  }
  if (password.length < 8 || password.length > 200) {
    return res.status(400).json({ ok: false, error: 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច 8 តួ' });
  }
  try {
    const r = await pool.query(
      'INSERT INTO baicbm_users (username, pass_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING RETURNING id, username',
      [username, await auth.hashPassword(password)]
    );
    if (!r.rows.length) return res.status(409).json({ ok: false, error: 'មានឈ្មោះនេះរួចហើយ' });
    res.status(201).json({ ok: true, item: r.rows[0] });
  } catch (err) { fail(res, err); }
});

app.delete('/api/users/:id', auth.requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok: false, error: 'Invalid user id' });
  try {
    const removed = await pool.query('DELETE FROM baicbm_users WHERE id = $1 RETURNING id', [id]);
    if (!removed.rowCount) return res.status(404).json({ ok:false, error:'User not found' });
    await writeActivity(req.user.id, 'user.deleted', id, {});
    res.json({ ok: true });
  } catch (err) { fail(res, err); }
});


function walletAmountLabel(amountMinor, currency) {
  const n = Number(amountMinor);
  return currency === 'USD' ? (n / 100).toFixed(2) : String(n);
}

async function settleBakongDeposit(depositId, apiResult) {
  if (!pool || !dbReady || !apiResult || Number(apiResult.responseCode) !== 0 || !apiResult.data) return false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM baicbm_wallet_deposits WHERE id=$1 FOR UPDATE', [depositId]);
    if (!locked.rowCount || !['pending','expired'].includes(locked.rows[0].status)) {
      await client.query('ROLLBACK');
      return false;
    }
    const deposit = locked.rows[0];
    // QR expiry stops new payments; it must not discard a payment already made.
    // Bakong's verified transaction result remains authoritative after QR expiry.
    const valid = bakong.validatePaidTransaction(apiResult, {
      amountMinor: Number(deposit.amount_minor),
      currency: deposit.currency
    });
    if (!valid) {
      await client.query("UPDATE baicbm_wallet_deposits SET status='review' WHERE id=$1 AND status IN ('pending','expired')", [depositId]);
      await client.query('COMMIT');
      console.error('[BAKONG] Payment details mismatch; deposit moved to review:', depositId);
      return false;
    }
    const data = apiResult.data;
    const txHash = String(data.hash || data.Hash || '').trim().toLowerCase();
    const fromAccount = String(data.fromAccountId || data.FromAccountId || '').trim();
    await client.query(
      `INSERT INTO baicbm_wallet_balances (user_id,currency,balance_minor)
       VALUES ($1,$2,$3)
       ON CONFLICT (user_id,currency) DO UPDATE
       SET balance_minor=baicbm_wallet_balances.balance_minor + EXCLUDED.balance_minor,
           updated_at=NOW()`,
      [deposit.user_id, deposit.currency, deposit.amount_minor]
    );
    await client.query(
      `INSERT INTO baicbm_wallet_transactions
       (user_id,type,amount_minor,currency,reference_type,reference_id)
       VALUES ($1,'deposit',$2,$3,'bakong_deposit',$4)`,
      [deposit.user_id, deposit.amount_minor, deposit.currency, deposit.id]
    );
    await client.query(
      "UPDATE baicbm_wallet_deposits SET status='paid', transaction_hash=$1, from_account_id=$2, paid_at=NOW() WHERE id=$3",
      [txHash, fromAccount || null, deposit.id]
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    // A transaction hash already attached to another deposit is a duplicate payment,
    // not a reason to credit again. Hold this deposit for manual review.
    if (err.code === '23505') {
      await pool.query(
        "UPDATE baicbm_wallet_deposits SET status='review' WHERE id=$1 AND status IN ('pending','expired')",
        [depositId]
      ).catch(() => {});
      console.error('[BAKONG] Duplicate transaction detected; deposit moved to review:', depositId);
      return false;
    }
    throw err;
  } finally {
    client.release();
  }
}

const bakongRetryState = new Map();
let bakongPollInProgress = false;

async function checkBakongDeposit(deposit) {
  const key = String(deposit.id);
  const retry = bakongRetryState.get(key);
  if (retry && retry.nextAt > Date.now()) return false;
  try {
    const result = await bakong.checkTransactionByMD5(deposit.qr_md5);
    bakongRetryState.delete(key);
    if (Number(result?.responseCode) === 0 && result.data) {
      return await settleBakongDeposit(deposit.id, result);
    }
    return false;
  } catch (err) {
    // Back off transient gateway/network failures instead of hammering Bakong.
    const attempts = (retry?.attempts || 0) + 1;
    const delayMs = Math.min(120000, 10000 * (2 ** Math.min(attempts - 1, 4)));
    bakongRetryState.set(key, { attempts, nextAt: Date.now() + delayMs });
    console.error('[BAKONG] Verification attempt failed; retry scheduled in ' + Math.round(delayMs / 1000) + 's:', err.message);
    return false;
  }
}

async function pollBakongDeposits() {
  if (!pool || !dbReady || !bakong.configReady() || bakongPollInProgress) return;
  bakongPollInProgress = true;
  try {
    // Keep checking even after the QR display expiry. A payment made before expiry
    // may only become visible to the verification API later.
    const pending = await pool.query(
      "SELECT id,user_id,amount_minor,currency,qr_md5,expires_at FROM baicbm_wallet_deposits WHERE status='pending' OR (status='expired' AND created_at >= NOW() - INTERVAL '24 hours') ORDER BY created_at ASC LIMIT 20"
    );
    for (const deposit of pending.rows) await checkBakongDeposit(deposit);
  } catch (err) {
    console.error('[BAKONG] Poller error:', err.message);
  } finally {
    bakongPollInProgress = false;
  }
}

app.get('/wallet', (req, res) => res.sendFile(path.join(publicDir, 'wallet.html')));

app.get('/api/wallet', async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const [balances, transactions] = await Promise.all([
      pool.query('SELECT currency,balance_minor,updated_at FROM baicbm_wallet_balances WHERE user_id=$1 ORDER BY currency', [req.user.id]),
      pool.query(
        `SELECT id,type,amount_minor,currency,reference_type,reference_id,created_at
         FROM baicbm_wallet_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30`,
        [req.user.id]
      )
    ]);
    res.json({ ok:true, balances:balances.rows, transactions:transactions.rows });
  } catch (err) { fail(res, err); }
});

app.post('/api/wallet/deposits', auth.limit('wallet-deposit', 5, 60 * 60 * 1000), async (req, res) => {
  if (!requireDb(res)) return;
  if (!bakong.configReady()) return res.status(503).json({ok:false,error:'Bakong មិនទាន់កំណត់រួចរាល់ទេ។ សូមទាក់ទង Admin។'});
  const currency = String(req.body?.currency || '').trim().toUpperCase();
  const amountMinor = Number(req.body?.amount_minor);
  const minimum = currency === 'USD' ? 1 : 100;
  const maximum = currency === 'USD' ? 10000000 : 100000000;
  if (!['USD','KHR'].includes(currency) || !Number.isSafeInteger(amountMinor) || amountMinor < minimum || amountMinor > maximum) {
    return res.status(400).json({ok:false,error:'ចំនួនទឹកប្រាក់មិនត្រឹមត្រូវ។'});
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const billNumber = 'BC' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
    const qr = await bakong.generateDepositQR({amountMinor,currency,billNumber});
    const created = await client.query(
      `INSERT INTO baicbm_wallet_deposits
       (user_id,amount_minor,currency,qr_payload,qr_md5,expires_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id,amount_minor,currency,status,expires_at,created_at`,
      [req.user.id,amountMinor,currency,qr.qr,qr.md5,qr.expiresAt]
    );
    await client.query('COMMIT');
    res.status(201).json({ok:true,item:{...created.rows[0],amount_label:walletAmountLabel(amountMinor,currency),qr_image:qr.qrImage}});
  } catch (err) {
    await client.query('ROLLBACK').catch(()=>{});
    console.error('[BAKONG] QR creation failed:',err.message);
    res.status(502).json({ok:false,error:'មិនអាចបង្កើត KHQR បានទេ។ សូមសាកល្បងម្ដងទៀត។'});
  } finally { client.release(); }
});

app.get('/api/wallet/deposits/:id', async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ok:false,error:'Invalid deposit id'});
  try {
    const found = await pool.query(
      'SELECT id,user_id,amount_minor,currency,status,expires_at,created_at,paid_at FROM baicbm_wallet_deposits WHERE id=$1 AND user_id=$2',
      [id,req.user.id]
    );
    if (!found.rowCount) return res.status(404).json({ok:false,error:'Deposit not found'});
    const latest = await pool.query(
      'SELECT id,amount_minor,currency,status,expires_at,created_at,paid_at FROM baicbm_wallet_deposits WHERE id=$1 AND user_id=$2',
      [id,req.user.id]
    );
    const item = latest.rows[0];
    // Report QR expiry separately from payment status so verification can continue.
    res.json({ok:true,item:{...item,qr_expired:new Date(item.expires_at).getTime() <= Date.now(),verification_pending:item.status === 'pending' || (item.status === 'expired' && new Date(item.created_at).getTime() >= Date.now() - 24 * 60 * 60 * 1000)}});
  } catch (err) { fail(res,err); }
});

function fail(res, err) {
  console.error('[API]', err.message);
  res.status(500).json({ ok: false, error: 'Server error' });
}

// ==================== HEALTH & STATUS ====================
app.get('/api/health', async (req, res) => {
  let dbStatus = 'not_configured';
  if (pool) {
    try {
      await pool.query('SELECT 1');
      dbStatus = 'connected';
      dbReady = true;
      dbLastError = '';
    } catch (err) {
      dbStatus = 'error';
      dbReady = false;
      dbLastError = err.message;
    }
  }
  res.json({
    ok: true,
    service: 'BAiCBM Full-Stack Server',
    version: '2.0.0',
    db: dbStatus,
    dbError: dbStatus === 'error' ? dbLastError : undefined,
    providers: {
      claude: Boolean(process.env.ANTHROPIC_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      kiritts_rest: Boolean(process.env.KIRI_API_KEY),
      kiritts_mcp_url: 'https://mcp.kiritts.com/mcp'
    },
    time: new Date().toISOString()
  });
});

// ==================== PROJECTS CRUD (PostgreSQL) ====================
app.get('/api/projects', async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const result = await pool.query(
      'SELECT id, title, video_mode, aspect, voice, script_text, wizard_json, created_at, updated_at FROM baicbm_projects WHERE ($1::boolean OR owner_id = $2) ORDER BY updated_at DESC, id DESC LIMIT 50',
      [req.user.admin, req.user.id]
    );
    res.json({ ok: true, items: result.rows });
  } catch (err) {
    fail(res, err);
  }
});

app.post('/api/projects', async (req, res) => {
  if (!requireDb(res)) return;
  const { title, video_mode, aspect, voice, script_text, wizard_json } = req.body || {};
  const cleanTitle = String(title || 'Untitled Project').trim().slice(0, 200) || 'Untitled Project';
  const cleanMode = ['slideshow', 'cel3d', 'kinetic'].includes(video_mode) ? video_mode : 'slideshow';
  const cleanAspect = aspect === '16:9' ? '16:9' : '9:16';
  const cleanVoice = String(voice || 'Maly').slice(0, 60);
  const cleanScript = String(script_text || '').slice(0, 50000);
  const cleanWizard = wizard_json && typeof wizard_json === 'object' ? wizard_json : {};

  try {
    const result = await pool.query(
      `INSERT INTO baicbm_projects (title, video_mode, aspect, voice, script_text, wizard_json, owner_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, title, video_mode, aspect, voice, script_text, wizard_json, created_at, updated_at`,
      [cleanTitle, cleanMode, cleanAspect, cleanVoice, cleanScript, JSON.stringify(cleanWizard), req.user.id]
    );
    res.status(201).json({ ok: true, item: result.rows[0] });
  } catch (err) {
    fail(res, err);
  }
});

app.delete('/api/projects/:id', async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ ok: false, error: 'Invalid project id' });
  }
  try {
    const result = await pool.query('DELETE FROM baicbm_projects WHERE id = $1 AND ($2::boolean OR owner_id = $3) RETURNING id', [id, req.user.admin, req.user.id]);
    if (!result.rows.length) {
      return res.status(404).json({ ok: false, error: 'Project not found' });
    }
    res.json({ ok: true, deletedId: id });
  } catch (err) {
    fail(res, err);
  }
});

// ==================== SKILLS CRUD (Claude & Gemini) ====================
app.get('/api/skills', async (req, res) => {
  if (!requireDb(res)) return;
  const platform = req.query.platform ? String(req.query.platform).toLowerCase() : '';
  try {
    let result;
    if (platform === 'claude' || platform === 'gemini') {
      result = await pool.query(
        'SELECT id, platform, name, description, content, meta_json, created_at, updated_at FROM baicbm_skills WHERE platform = $1 AND ($2::boolean OR owner_id = $3) ORDER BY updated_at DESC, id DESC LIMIT 100',
        [platform, req.user.admin, req.user.id]
      );
    } else {
      result = await pool.query(
        'SELECT id, platform, name, description, content, meta_json, created_at, updated_at FROM baicbm_skills WHERE ($1::boolean OR owner_id = $2) ORDER BY updated_at DESC, id DESC LIMIT 100',
        [req.user.admin, req.user.id]
      );
    }
    res.json({ ok: true, items: result.rows });
  } catch (err) {
    fail(res, err);
  }
});

app.post('/api/skills', async (req, res) => {
  if (!requireDb(res)) return;
  const { platform, name, description, content, meta_json } = req.body || {};
  const cleanPlat = platform === 'gemini' ? 'gemini' : 'claude';
  const cleanName = String(name || 'untitled-skill').trim().slice(0, 160);
  const cleanDesc = String(description || '').slice(0, 2000);
  const cleanContent = String(content || '').slice(0, 100000);
  const cleanMeta = meta_json && typeof meta_json === 'object' ? meta_json : {};

  try {
    const result = await pool.query(
      `INSERT INTO baicbm_skills (platform, name, description, content, meta_json, owner_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, platform, name, description, content, meta_json, created_at, updated_at`,
      [cleanPlat, cleanName, cleanDesc, cleanContent, JSON.stringify(cleanMeta), req.user.id]
    );
    res.status(201).json({ ok: true, item: result.rows[0] });
  } catch (err) {
    fail(res, err);
  }
});

app.delete('/api/skills/:id', async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ ok: false, error: 'Invalid skill id' });
  }
  try {
    const result = await pool.query('DELETE FROM baicbm_skills WHERE id = $1 AND ($2::boolean OR owner_id = $3) RETURNING id', [id, req.user.admin, req.user.id]);
    if (!result.rows.length) {
      return res.status(404).json({ ok: false, error: 'Skill not found' });
    }
    res.json({ ok: true, deletedId: id });
  } catch (err) {
    fail(res, err);
  }
});

// ==================== AI SERVER-SIDE PROXIES ====================

/* ==================== SKILL MARKETPLACE ==================== */
app.get('/api/marketplace/skills', async (req,res) => {
  if(!requireDb(res)) return;
  const platform=String(req.query.platform||'').toLowerCase();
  if(!['claude','gemini'].includes(platform)) return res.status(400).json({ok:false,error:'Invalid platform'});
  try {
    const r=await pool.query('SELECT m.id,m.platform,m.title,m.description,m.image_url,m.price_minor,m.currency,m.seller_id,u.username AS seller_name,m.created_at,(m.seller_id=$2) AS is_owner,TRUE AS purchased FROM baicbm_marketplace_skills m JOIN baicbm_users u ON u.id=m.seller_id WHERE m.platform=$1 AND m.active=TRUE ORDER BY m.created_at DESC LIMIT 100',[platform,req.user.id]);
    res.json({ok:true,items:r.rows});
  } catch(err){fail(res,err);}
});
app.post('/api/marketplace/skills',auth.limit('marketplace-publish',10,60*60*1000),async(req,res)=>{
  if(!requireDb(res)) return;
  const platform=String(req.body?.platform||'').toLowerCase();
  const title=String(req.body?.title||'').trim().slice(0,160);
  const description=String(req.body?.description||'').trim().slice(0,2000);
  const imageUrl=String(req.body?.image_url||'').trim().slice(0,1000);
  const content=String(req.body?.content||'').trim().slice(0,100000);
  const currency=String(req.body?.currency||'USD').toUpperCase();
  const priceMinor=Number(req.body?.price_minor);
  if(!['claude','gemini'].includes(platform)||!title||!content||!['USD','KHR'].includes(currency)||!Number.isSafeInteger(priceMinor)||priceMinor<1||priceMinor>100000000)
    return res.status(400).json({ok:false,error:'សូមបំពេញចំណងជើង មាតិកា និងតម្លៃឱ្យត្រឹមត្រូវ។'});
  if(imageUrl){try{const u=new URL(imageUrl);if(u.protocol!=='https:')throw new Error();}catch(_){return res.status(400).json({ok:false,error:'តំណរូបភាពត្រូវជា HTTPS URL ត្រឹមត្រូវ។'});}}
  try{
    const r=await pool.query('INSERT INTO baicbm_marketplace_skills(seller_id,platform,title,description,image_url,price_minor,currency,content) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,platform,title,description,image_url,price_minor,currency,created_at',[req.user.id,platform,title,description,imageUrl,priceMinor,currency,content]);
    res.status(201).json({ok:true,item:r.rows[0]});
  }catch(err){fail(res,err);}
});
app.post('/api/marketplace/skills/:id/purchase',auth.limit('marketplace-purchase',20,60*60*1000),async(req,res)=>{
  if(!requireDb(res)) return;
  const listingId=Number(req.params.id);
  // Free launch mode: grant access without touching wallet balances or payment ledgers.
  if (Number.isSafeInteger(listingId) && listingId > 0) {
    try {
      const freeItem = await pool.query('SELECT id FROM baicbm_marketplace_skills WHERE id=$1 AND active=TRUE', [listingId]);
      if (!freeItem.rowCount) return res.status(404).json({ok:false,error:'Skill នេះមិនមានទៀតទេ។'});
      return res.json({ok:true,free_access:true,message:'បានបើកការចូលប្រើ Skill ដោយឥតគិតថ្លៃ។'});
    } catch (err) { return fail(res,err); }
  }
  if(!Number.isSafeInteger(listingId)||listingId<=0)return res.status(400).json({ok:false,error:'Invalid skill id'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const found=await client.query('SELECT id,seller_id,price_minor,currency,active FROM baicbm_marketplace_skills WHERE id=$1 FOR UPDATE',[listingId]);
    if(!found.rowCount){await client.query('ROLLBACK');return res.status(404).json({ok:false,error:'រកមិនឃើញ Skill នេះទេ។'});}
    const item=found.rows[0];
    if(!item.active){await client.query('ROLLBACK');return res.status(404).json({ok:false,error:'Skill នេះមិនមានលក់ទៀតទេ។'});}
    if(Number(item.seller_id)===Number(req.user.id)){await client.query('ROLLBACK');return res.status(400).json({ok:false,error:'អ្នកមិនអាចទិញ Skill ផ្ទាល់ខ្លួនបានទេ។'});}
    const old=await client.query('SELECT id FROM baicbm_marketplace_purchases WHERE buyer_id=$1 AND listing_id=$2',[req.user.id,listingId]);
    if(old.rowCount){await client.query('COMMIT');return res.json({ok:true,already_purchased:true,purchase_id:old.rows[0].id});}
    await client.query('INSERT INTO baicbm_wallet_balances(user_id,currency,balance_minor) VALUES($1,$2,0) ON CONFLICT(user_id,currency) DO NOTHING',[req.user.id,item.currency]);
    const balance=await client.query('SELECT balance_minor FROM baicbm_wallet_balances WHERE user_id=$1 AND currency=$2 FOR UPDATE',[req.user.id,item.currency]);
    if(BigInt(balance.rows[0].balance_minor)<BigInt(item.price_minor)){await client.query('ROLLBACK');return res.status(409).json({ok:false,error:'សមតុល្យ Wallet មិនគ្រប់គ្រាន់ទេ។ សូមបញ្ចូលប្រាក់ជាមុន។'});}
    await client.query('INSERT INTO baicbm_wallet_balances(user_id,currency,balance_minor) VALUES($1,$2,0) ON CONFLICT(user_id,currency) DO NOTHING',[item.seller_id,item.currency]);
    await client.query('UPDATE baicbm_wallet_balances SET balance_minor=balance_minor-$3,updated_at=NOW() WHERE user_id=$1 AND currency=$2',[req.user.id,item.currency,item.price_minor]);
    await client.query('UPDATE baicbm_wallet_balances SET balance_minor=balance_minor+$3,updated_at=NOW() WHERE user_id=$1 AND currency=$2',[item.seller_id,item.currency,item.price_minor]);
    const p=await client.query('INSERT INTO baicbm_marketplace_purchases(buyer_id,listing_id,seller_id,amount_minor,currency) VALUES($1,$2,$3,$4,$5) RETURNING id',[req.user.id,listingId,item.seller_id,item.price_minor,item.currency]);
    const pid=p.rows[0].id;
    await client.query("INSERT INTO baicbm_wallet_transactions(user_id,type,amount_minor,currency,reference_type,reference_id) VALUES($1,'debit',$2,$3,'marketplace_purchase',$4)",[req.user.id,item.price_minor,item.currency,pid]);
    await client.query("INSERT INTO baicbm_wallet_transactions(user_id,type,amount_minor,currency,reference_type,reference_id) VALUES($1,'adjustment',$2,$3,'marketplace_sale',$4)",[item.seller_id,item.price_minor,item.currency,pid]);
    await client.query('COMMIT');
    res.status(201).json({ok:true,purchase_id:pid,message:'បានទិញ Skill ជោគជ័យ។'});
  }catch(err){await client.query('ROLLBACK').catch(()=>{});if(err.code==='23505')return res.status(409).json({ok:false,error:'ការទិញនេះត្រូវបានដំណើរការរួចហើយ។'});fail(res,err);}
  finally{client.release();}
});
app.get('/api/marketplace/skills/:id/content',async(req,res)=>{
  if(!requireDb(res))return;
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({ok:false,error:'Invalid skill id'});
  try{
    const r=await pool.query('SELECT m.id,m.title,m.content FROM baicbm_marketplace_skills m WHERE m.id=$1 AND (TRUE OR m.seller_id=$2 OR EXISTS(SELECT 1 FROM baicbm_marketplace_purchases p WHERE p.listing_id=m.id AND p.buyer_id=$2))',[id,req.user.id]);
    if(!r.rowCount)return res.status(403).json({ok:false,error:'ត្រូវទិញ Skill នេះជាមុនសិន។'});
    res.json({ok:true,item:r.rows[0]});
  }catch(err){fail(res,err);}
});

app.post('/api/ai/claude', async (req, res) => {
  const { prompt, model, system, apiKey } = req.body || {};
  const key = (process.env.ANTHROPIC_API_KEY || apiKey || '').trim();
  if (!key) {
    return res.status(400).json({ ok: false, error: 'ANTHROPIC_API_KEY is not configured on the server.' });
  }
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ ok: false, error: 'prompt is required.' });
  }
  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: system || 'You are BAiCBM, a Khmer-first AI Video & Skill Studio assistant.',
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({ ok: false, error: data.error?.message || 'Claude API error' });
    }
    const text = (data.content || []).map(b => b.text || '').join('\n').trim();
    res.json({ ok: true, text, model: data.model });
  } catch (err) {
    fail(res, err);
  }
});

app.post('/api/ai/gemini', async (req, res) => {
  const { prompt, model, apiKey } = req.body || {};
  const key = (process.env.GEMINI_API_KEY || apiKey || '').trim();
  if (!key) {
    return res.status(400).json({ ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
  }
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ ok: false, error: 'prompt is required.' });
  }
  const safeModel = String(model || 'gemini-2.5-flash').replace(/[^a-zA-Z0-9.-]/g, '');
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({ ok: false, error: data.error?.message || 'Gemini API error' });
    }
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim() || '';
    res.json({ ok: true, text, model: safeModel });
  } catch (err) {
    fail(res, err);
  }
});

// ==================== OPTIONAL KIRITTS REST API PROXY ====================
app.post('/api/tts/kiri', async (req, res) => {
  const { input, voice, apiKey, speed } = req.body || {};
  const key = (process.env.KIRI_API_KEY || apiKey || '').trim();
  if (!key) {
    return res.status(400).json({
      ok: false,
      error: 'KIRI_API_KEY not set. Use KiriTTS MCP (https://mcp.kiritts.com/mcp) or set KIRI_API_KEY in Railway Variables.'
    });
  }
  if (!input || typeof input !== 'string') {
    return res.status(400).json({ ok: false, error: 'input text is required.' });
  }
  try {
    const upstream = await fetch('https://api.kiritts.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'kiritts',
        voice: voice || 'Maly',
        input: input.slice(0, 4096),
        response_format: 'mp3',
        ...(speed && Number(speed) !== 1 ? { speed: Number(speed) } : {})
      })
    });
    if (!upstream.ok) {
      const errText = await upstream.text();
      console.error('[TTS]', upstream.status, errText.slice(0, 300));
      const msg = [401, 403].includes(upstream.status) ? 'KIRI_API_KEY មិនត្រឹមត្រូវ (សូមប្រាប់ Admin)'
        : upstream.status === 429 ? 'KiriTTS រវល់ ឬអស់ quota' : 'KiriTTS បង្កើតសំឡេងមិនបាន';
      return res.status(502).json({ ok: false, error: msg });
    }
    const arrBuf = await upstream.arrayBuffer();
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(Buffer.from(arrBuf));
  } catch (err) {
    fail(res, err);
  }
});

// ==================== STATIC FRONTEND ====================
app.use(express.static(publicDir, { extensions: ['html'] }));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ ok: false, error: 'API route not found' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

// ==================== START SERVER ====================
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`[BAiCBM] Server listening on http://0.0.0.0:${PORT}`);
  await initDatabase();
  const bakongPoller = setInterval(pollBakongDeposits, 15000);
  bakongPoller.unref();
});
