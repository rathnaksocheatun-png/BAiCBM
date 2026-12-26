'use strict';
require('dotenv').config();

const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const createAuth = require('./auth');
const { OAuth2Client } = require('google-auth-library');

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

      CREATE TABLE IF NOT EXISTS baicbm_users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(40) NOT NULL UNIQUE,
        pass_hash TEXT NOT NULL,
        email VARCHAR(320) UNIQUE,
        google_sub VARCHAR(255) UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS email VARCHAR(320);
      ALTER TABLE baicbm_users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255);
      CREATE UNIQUE INDEX IF NOT EXISTS baicbm_users_email_unique ON baicbm_users (LOWER(email)) WHERE email IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS baicbm_users_google_sub_unique ON baicbm_users (google_sub) WHERE google_sub IS NOT NULL;
      ALTER TABLE baicbm_projects ADD COLUMN IF NOT EXISTS owner_id INTEGER;
      ALTER TABLE baicbm_skills ADD COLUMN IF NOT EXISTS owner_id INTEGER;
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
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_CLIENT_SECRET = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
const GOOGLE_REDIRECT_URI = (process.env.GOOGLE_REDIRECT_URI || 'https://baicbm.up.railway.app/auth/google/callback').trim();
const googleOAuthClient = new OAuth2Client(GOOGLE_CLIENT_ID);
app.get('/auth/google', (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return res.redirect('/login?google=not-configured');
  const state = require('crypto').randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie', `baicbm_oauth_state=${state}; Path=/auth/google/callback; HttpOnly; SameSite=Lax; Secure; Max-Age=600`);
  const params = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: GOOGLE_REDIRECT_URI, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
});
app.get('/auth/google/callback', async (req, res) => {
  const cookies = String(req.headers.cookie || '').split(';').map(v => v.trim());
  const stateCookie = cookies.find(v => v.startsWith('baicbm_oauth_state='));
  const cookieState = stateCookie ? stateCookie.slice('baicbm_oauth_state='.length) : '';
  const state = String(req.query.state || '');
  const clearOAuthStateCookie = () => res.append('Set-Cookie', 'baicbm_oauth_state=; Path=/auth/google/callback; HttpOnly; SameSite=Lax; Secure; Max-Age=0');
  if (!state || !cookieState || state !== cookieState) { clearOAuthStateCookie(); return res.redirect('/login?google=invalid-state'); }
  if (req.query.error || !req.query.code) { clearOAuthStateCookie(); return res.redirect('/login?google=cancelled'); }
  if (!pool || !dbReady) { clearOAuthStateCookie(); return res.redirect('/login?google=db-unavailable'); }
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: String(req.query.code), client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, redirect_uri: GOOGLE_REDIRECT_URI, grant_type: 'authorization_code' })
    });
    if (!tokenResponse.ok) throw new Error('Google token exchange failed');
    const tokens = await tokenResponse.json();
    if (!tokens.id_token) throw new Error('Google did not return an ID token');
    const ticket = await googleOAuthClient.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    const profile = ticket.getPayload();
    if (!profile || profile.email_verified !== true || !profile.sub || !profile.email) throw new Error('Google account verification failed');
    const email = String(profile.email).trim().toLowerCase();
    let found = await pool.query('SELECT id, username, pass_hash, email, google_sub FROM baicbm_users WHERE google_sub = $1 LIMIT 1', [profile.sub]);
    let user = found.rows[0];
    if (!user) {
      found = await pool.query('SELECT id, username, pass_hash, email, google_sub FROM baicbm_users WHERE LOWER(email) = $1 LIMIT 1', [email]);
      user = found.rows[0];
    }
    if (user) {
      if (user.google_sub && user.google_sub !== profile.sub) throw new Error('Email is already linked to another Google account');
      await pool.query('UPDATE baicbm_users SET email = $1, google_sub = $2 WHERE id = $3', [email, profile.sub, user.id]);
    } else {
      const base = (email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30) || 'googleuser').replace(/^[^a-z0-9]+/, '') || 'googleuser';
      let username = base, n = 1;
      while ((await pool.query('SELECT 1 FROM baicbm_users WHERE username = $1', [username])).rowCount) username = (base.slice(0, 34) + n++).slice(0, 40);
      const passHash = await auth.hashPassword(require('crypto').randomBytes(48).toString('hex'));
      const created = await pool.query('INSERT INTO baicbm_users (username, pass_hash, email, google_sub) VALUES ($1,$2,$3,$4) RETURNING id, username, pass_hash', [username, passHash, email, profile.sub]);
      user = created.rows[0];
    }
    auth.issueExternal(req, res, user);
    clearOAuthStateCookie();
    res.redirect('/');
  } catch (err) {
    console.error('[GOOGLE_OAUTH]', err.message);
    clearOAuthStateCookie();
    res.redirect('/login?google=failed');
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
app.use('/api', auth.limit('api', 120, 60 * 1000));
const aiLimits = [auth.limit('ai-min', 15, 60 * 1000), auth.limit('ai-day', 200, 24 * 60 * 60 * 1000)];
app.use(['/api/ai', '/api/tts'], aiLimits);

app.post('/api/auth/logout', auth.logout);
app.get('/api/auth/me', (req, res) => res.json({ ok: true, user: req.user }));

// ==================== USER MANAGEMENT (admin only) ====================
app.get('/api/users', auth.requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const r = await pool.query('SELECT id, username, created_at FROM baicbm_users ORDER BY id');
    res.json({ ok: true, items: r.rows });
  } catch (err) { fail(res, err); }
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
    await pool.query('DELETE FROM baicbm_users WHERE id = $1', [id]);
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
      return res.status(upstream.status).json({ ok: false, error: errText.slice(0, 300) });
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
