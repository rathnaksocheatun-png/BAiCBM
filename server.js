'use strict';
require('dotenv').config();

const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const createAuth = require('./auth');

const app = express();
const PORT = Number(process.env.PORT || 3000);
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

      CREATE TABLE IF NOT EXISTS baicbm_store_skills (
        id SERIAL PRIMARY KEY, platform VARCHAR(16) NOT NULL CHECK (platform IN ('claude','gemini')),
        title VARCHAR(160) NOT NULL, description TEXT NOT NULL DEFAULT '',
        price_minor INTEGER NOT NULL CHECK (price_minor > 0), currency VARCHAR(8) NOT NULL DEFAULT 'KHR',
        image_data TEXT NOT NULL DEFAULT '', file_name VARCHAR(200) NOT NULL, file_content TEXT NOT NULL,
        published BOOLEAN NOT NULL DEFAULT TRUE, created_by INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS baicbm_skill_keys (
        id BIGSERIAL PRIMARY KEY, skill_id INTEGER NOT NULL REFERENCES baicbm_store_skills(id) ON DELETE CASCADE,
        key_hash VARCHAR(64) NOT NULL UNIQUE, key_hint VARCHAR(12) NOT NULL,
        redeemed_by INTEGER, redeemed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS baicbm_skill_unlocks (
        user_id INTEGER NOT NULL, skill_id INTEGER NOT NULL REFERENCES baicbm_store_skills(id) ON DELETE CASCADE,
        key_id BIGINT NOT NULL UNIQUE REFERENCES baicbm_skill_keys(id), unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY(user_id, skill_id)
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
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS membership_status VARCHAR(20) NOT NULL DEFAULT 'inactive';
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS membership_expires_at TIMESTAMPTZ;
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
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

// ==================== SKILL MARKETPLACE & ONE-TIME KEYS ====================
const crypto = require('crypto');
app.get('/skills-store', (req, res) => res.sendFile(path.join(publicDir, 'marketplace.html')));
app.get('/admin/skills', auth.requireAdmin, (req, res) => res.sendFile(path.join(publicDir, 'admin-skills.html')));

app.get('/api/store/skills', async (req, res) => {
  if (!requireDb(res)) return;
  const platform = String(req.query.platform || '').toLowerCase();
  if (!['claude','gemini'].includes(platform)) return res.status(400).json({ok:false,error:'Invalid platform'});
  try {
    const r = await pool.query(`SELECT s.id,s.platform,s.title,s.description,s.price_minor,s.currency,s.image_data,s.file_name,s.created_at,
      EXISTS(SELECT 1 FROM baicbm_skill_unlocks u WHERE u.user_id=$1 AND u.skill_id=s.id) AS unlocked
      FROM baicbm_store_skills s WHERE s.platform=$2 AND s.published=TRUE ORDER BY s.created_at DESC`,[req.user.id,platform]);
    res.json({ok:true,items:r.rows});
  } catch(err){ fail(res,err); }
});
app.get('/api/store/skills/:id/file', async (req,res)=>{
  if(!requireDb(res)) return;
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<=0) return res.status(400).json({ok:false,error:'Invalid skill'});
  try{
    const r=await pool.query(`SELECT s.file_name,s.file_content FROM baicbm_store_skills s
      JOIN baicbm_skill_unlocks u ON u.skill_id=s.id AND u.user_id=$1
      WHERE s.id=$2 AND s.published=TRUE`,[req.user.id,id]);
    if(!r.rowCount) return res.status(403).json({ok:false,error:'Skill locked. Redeem a valid key first.'});
    res.setHeader('Content-Type','text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition',`attachment; filename="${String(r.rows[0].file_name).replace(/[^a-zA-Z0-9._-]/g,'_')}"`);
    res.send(r.rows[0].file_content);
  }catch(err){fail(res,err);}
});
app.post('/api/store/keys/redeem', async(req,res)=>{
  if(!requireDb(res)) return;
  const code=String(req.body?.key||'').trim().toUpperCase();
  if(!/^[A-F0-9-]{20,64}$/.test(code)) return res.status(400).json({ok:false,error:'កូនសោមិនត្រឹមត្រូវ'});
  const digest=crypto.createHash('sha256').update(code).digest('hex');
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const k=await client.query('SELECT id,skill_id,redeemed_by FROM baicbm_skill_keys WHERE key_hash=$1 FOR UPDATE',[digest]);
    if(!k.rowCount){await client.query('ROLLBACK');return res.status(404).json({ok:false,error:'រកកូនសោមិនឃើញ'});}
    if(k.rows[0].redeemed_by!==null){await client.query('ROLLBACK');return res.status(409).json({ok:false,error:'កូនសោនេះត្រូវបានប្រើរួចហើយ'});}
    await client.query('INSERT INTO baicbm_skill_unlocks(user_id,skill_id,key_id) VALUES($1,$2,$3)',[req.user.id,k.rows[0].skill_id,k.rows[0].id]);
    await client.query('UPDATE baicbm_skill_keys SET redeemed_by=$1,redeemed_at=NOW() WHERE id=$2',[req.user.id,k.rows[0].id]);
    await client.query('COMMIT');
    res.json({ok:true,skill_id:k.rows[0].skill_id,message:'បានដោះសោ Skill'});
  }catch(err){await client.query('ROLLBACK').catch(()=>{});if(err.code==='23505')return res.status(409).json({ok:false,error:'អ្នកបានដោះសោ Skill នេះរួចហើយ'});fail(res,err);}
  finally{client.release();}
});
app.get('/api/admin/store/skills',auth.requireAdmin,async(req,res)=>{
  if(!requireDb(res))return;
  try{
    const r=await pool.query(`SELECT s.id,s.platform,s.title,s.description,s.price_minor,s.currency,s.file_name,s.published,s.created_at,
      (SELECT COUNT(*)::int FROM baicbm_skill_keys k WHERE k.skill_id=s.id) AS keys_created,
      (SELECT COUNT(*)::int FROM baicbm_skill_unlocks u WHERE u.skill_id=s.id) AS unlocks
      FROM baicbm_store_skills s ORDER BY s.created_at DESC`);
    res.json({ok:true,items:r.rows});
  }catch(err){fail(res,err);}
});
app.post('/api/admin/store/skills',auth.requireAdmin,async(req,res)=>{
  if(!requireDb(res))return;
  const platform=String(req.body?.platform||'').toLowerCase(), title=String(req.body?.title||'').trim().slice(0,160);
  const description=String(req.body?.description||'').trim().slice(0,2000);
  const fileName=String(req.body?.file_name||'skill.md').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,200);
  const content=String(req.body?.file_content||''), price=Number(req.body?.price_minor), image=String(req.body?.image_data||'');
  if(!['claude','gemini'].includes(platform)||title.length<2||!content||content.length>200000||!Number.isSafeInteger(price)||price<1||price>100000000||
    (image&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image))||image.length>1500000)
    return res.status(400).json({ok:false,error:'ព័ត៌មាន Skill មិនត្រឹមត្រូវ ឬ File/Image ធំពេក'});
  try{
    const r=await pool.query(`INSERT INTO baicbm_store_skills(platform,title,description,price_minor,currency,image_data,file_name,file_content,created_by)
      VALUES($1,$2,$3,$4,'KHR',$5,$6,$7,$8) RETURNING id,title,platform,price_minor`,
      [platform,title,description,price,image,fileName,content,req.user.id]);
    await writeActivity(req.user.id,'store.skill.created',null,{skill_id:r.rows[0].id,platform});
    res.status(201).json({ok:true,item:r.rows[0]});
  }catch(err){fail(res,err);}
});
app.post('/api/admin/store/skills/:id/keys',auth.requireAdmin,async(req,res)=>{
  if(!requireDb(res))return;
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<=0)return res.status(400).json({ok:false,error:'Invalid skill'});
  const code=crypto.randomBytes(16).toString('hex').toUpperCase(), digest=crypto.createHash('sha256').update(code).digest('hex');
  try{
    const r=await pool.query('INSERT INTO baicbm_skill_keys(skill_id,key_hash,key_hint) SELECT id,$2,$3 FROM baicbm_store_skills WHERE id=$1 RETURNING id',[id,digest,code.slice(-6)]);
    if(!r.rowCount)return res.status(404).json({ok:false,error:'Skill not found'});
    await writeActivity(req.user.id,'store.skill_key.created',null,{skill_id:id});
    res.status(201).json({ok:true,key:code});
  }catch(err){fail(res,err);}
});
app.delete('/api/admin/store/skills/:id',auth.requireAdmin,async(req,res)=>{
  if(!requireDb(res))return;
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<=0)return res.status(400).json({ok:false,error:'Invalid skill'});
  try{
    const r=await pool.query('DELETE FROM baicbm_store_skills WHERE id=$1 RETURNING id',[id]);
    if(!r.rowCount)return res.status(404).json({ok:false,error:'Skill not found'});
    await writeActivity(req.user.id,'store.skill.deleted',null,{skill_id:id});
    res.json({ok:true});
  }catch(err){fail(res,err);}
});

// ==================== AI SERVER-SIDE PROXIES ====================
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
});
