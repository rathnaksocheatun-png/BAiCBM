# BAiCBM v2.1 — Modular Full-Stack Railway Edition

**B**oss • **Ai** • **C**ontrol • **B**y • **M**e

## រចនាសម្ព័ន្ធឯកសារ (Modular & Lightweight)
```text
BAiCBM/
├── server.js          # Express Backend + PostgreSQL + AI/KiriTTS API proxies
├── package.json       # Dependencies (express, pg, dotenv)
├── railway.json       # Railway deployment config + /api/health check
├── .env.example       # Environment variables template
├── .gitignore         # Ignore node_modules and .env
└── public/
    ├── index.html     # Clean HTML structure only (ultra-lightweight!)
    ├── css/
    │   └── style.css  # Extracted CSS (browser-cached)
    ├── js/
    │   └── app.js     # Extracted JS + Cloud DB Sync (browser-cached)
    └── assets/
        └── scene*.jpg # Extracted scene images (served directly)
```

## ជំហាន Deploy លើ Railway
1. Push ថត `BAiCBM/` ទៅ GitHub Repo។
2. លើ Railway: **New Project → Deploy from GitHub Repo**។
3. បន្ថែម Database: **+ New → Database → Add PostgreSQL**។
4. ក្នុង Web Service → **Variables**:
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `ANTHROPIC_API_KEY` *(ស្រេចចិត្ត)*
   - `GEMINI_API_KEY` *(ស្រេចចិត្ត)*
   - `KIRI_API_KEY` *(ស្រេចចិត្ត)*
5. Generate Domain ហើយបើក `/api/health` ដើម្បីបញ្ជាក់ `"db": "connected"`។

## Authentication: email/password + Google

The login page supports self-service account creation with email and password, plus Google OAuth.

Set these Railway service variables:
- `ADMIN_PASSWORD` (at least 12 characters)
- `SESSION_SECRET` (long random secret)
- `DATABASE_URL` (PostgreSQL connection)
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI=https://baicbm.up.railway.app/auth/google/callback`

In Google Cloud Console, configure an OAuth Client ID of type **Web application**, add `https://baicbm.up.railway.app` as an authorized JavaScript origin, and add the exact callback URL above as an authorized redirect URI. Google sign-in remains unavailable until the client ID and secret are configured. Existing username/password accounts and the admin login are retained. New email/password accounts require an email and a password of at least 8 characters.
