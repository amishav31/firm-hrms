# Orion HRMS — Production Deployment Notes (Phase 1 Backend Hardening)

This document covers **backend production hardening** completed in Phase 1.

For **Oracle Cloud Ubuntu VM**, PM2, Cloudflare Tunnel, directory layout, and the full cutover runbook, see **[`ORACLE_DEPLOYMENT.md`](./ORACLE_DEPLOYMENT.md)** (Phase 3 preparation).

For **Render + Netlify + Postgres + AWS S3** (no persistent disk), see **[`RENDER_NETLIFY.md`](./RENDER_NETLIFY.md)**.

## Required environment variables

| Variable | Required | Notes |
|---|---|---|
| `JWT_SECRET` | **Yes in production** | ≥64 characters (e.g. `randomBytes(32).toString('hex')`). App **refuses to start** in production if missing/weak/placeholder. |
| `NODE_ENV` | Recommended | Set to `production` on the VM. |
| `PORT` | Optional | Default `3000`. |
| `DB_PATH` | Recommended in prod | Absolute path, e.g. `/var/lib/orion-hrms/hrms.db`. Alias: `DB` (legacy). |
| `PHOTOS_DIR` | Recommended in prod | Absolute path, e.g. `/var/lib/orion-hrms/photos`. |
| `ADMIN_PASSWORD` | First-run only | Used **only** when the users table is empty. Never resets an existing admin. |
| `OFFICE_LAT` / `OFFICE_LNG` / `OFFICE_RADIUS` | Optional | Office geofence. Validated if set. |
| `TZ_NAME` | Optional | Default `Asia/Kolkata`. Must be a valid IANA timezone. |
| `MAX_GEO_ACC` | Optional | Punch accuracy cap (metres). |

Copy `.env.example` → `.env` for local development. Do **not** commit `.env`.

### Generate a secure JWT secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Database and photos layout (Oracle VM)

```text
/opt/orion-hrms/                 # application code
/var/lib/orion-hrms/             # persistent data
  hrms.db
  photos/
```

```bash
sudo mkdir -p /var/lib/orion-hrms/photos
sudo chown -R <app-user>:<app-user> /var/lib/orion-hrms
sudo chmod 750 /var/lib/orion-hrms
```

Point the process at:

```bash
export DB_PATH=/var/lib/orion-hrms/hrms.db
export PHOTOS_DIR=/var/lib/orion-hrms/photos
```

**Important:** Keep the real `hrms.db` and `photos/` outside the git checkout so deploys cannot accidentally open a new empty DB.

## Starting the application

Development (existing local DB in project root):

```bash
npm install
npm run server
# In another terminal for hot reload UI:
npm run dev:web
# or: npm start  (API only; use Vite on :5173)
```

Production (after frontend build):

```bash
npm ci
npm install --prefix prototype
npm run build:web
# Confirms: prototype/dist/index.html exists
export NODE_ENV=production
export JWT_SECRET='<long-random-secret>'
export DB_PATH=/var/lib/orion-hrms/hrms.db
export PHOTOS_DIR=/var/lib/orion-hrms/photos
npm start
```

Express serves `prototype/dist` when present (preferred over legacy `public/`).  
The React app calls same-origin `/api` — no Vite proxy is required in production.

Single Node process only (SQLite is not multi-writer safe across processes).

### Legacy `public/` frontend

The root `public/` folder is a legacy non-React UI. Express uses it **only** if `prototype/dist` is missing. For production deployments, always run `npm run build:web` so `prototype/dist` is primary. Keep `public/` in the repo as a fallback; do not deploy it as the main UI.

## Health check

```bash
curl -s http://127.0.0.1:3000/api/health
```

Expected HTTP 200:

```json
{
  "status": "ok",
  "timestamp": "...",
  "database": "connected",
  "environment": "production"
}
```

HTTP 503 if the database cannot be queried.

## Security measures implemented (Phase 1)

- Production JWT_SECRET validation (length + placeholder rejection)
- Configurable absolute `DB_PATH` / `PHOTOS_DIR`
- Helmet security headers (CSP tuned for same-origin SPA)
- Rate limiting on `/api/login` and `/api/me/password` (30 / 15 min / IP)
- Health endpoint without secrets
- Static files limited to `prototype/dist` or `public/` (not project root)
- Dotfiles denied in static middleware
- Auth failure logging without passwords/tokens
- Graceful SIGINT/SIGTERM shutdown

## Auth rate limit configuration

- Window: 15 minutes  
- Max: 30 attempts per IP  
- Applies to: `POST /api/login`, `POST /api/me/password`  
- Excess → HTTP 429  

## Remaining manual / later-phase requirements

See [`ORACLE_DEPLOYMENT.md`](./ORACLE_DEPLOYMENT.md) for the detailed plan. Summary:

- Provision Oracle Always Free VM and confirm shape / RAM / disk / CPU arch in the console
- PM2 process manager + restart on reboot (`ecosystem.config.cjs`)
- HTTPS via Cloudflare Tunnel (preferred) — do not expose public port 3000
- Firewall / security lists on Oracle Cloud (SSH only inbound)
- Migrate real `hrms.db` and `photos/` once; automated backups thereafter
- Rotate shared temporary staff passwords if any remain
- Frontend phone punch test under HTTPS

## Scripts (not publicly served)

Maintenance scripts such as `seed-employees.js`, `list-users.js`, `check-login.js` live in the project root. Express does **not** serve the project root as static files. Do not place credential exports under `public/` or `prototype/dist/`.
