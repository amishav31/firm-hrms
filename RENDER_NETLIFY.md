# Orion HRMS — Render (API) + Netlify (Frontend) + AWS S3

This stack replaces SQLite disk + local photos with **Postgres** and **S3** so Render does **not** need a persistent disk.

## Architecture

- **Netlify** — React SPA (`prototype/`)
- **Render Web Service** — Express API (`server.js`)
- **Render Postgres** — `DATABASE_URL`
- **AWS S3** — attendance selfies (`S3_BUCKET`)

## Netlify settings

| Field | Value |
|---|---|
| Base directory | `prototype` |
| Build command | `npm run build` |
| Publish directory | `dist` |

**Environment variable**

```text
VITE_API_BASE=https://YOUR-RENDER-SERVICE.onrender.com
```

(no trailing slash)

## Render Web Service

1. New **Web Service** from the GitHub repo.
2. Add a **Postgres** database; copy `Internal Database URL` → `DATABASE_URL`.
3. Build / start:

```text
Build command:  npm ci --omit=dev
Start command:  npm start
```

If `npm ci` fails because `package-lock.json` is missing on GitHub, push the lockfile first. Temporary fallback: `npm install --omit=dev`.

(Node 20.x)

4. Environment variables (see `.env.example`):

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | Yes | `production` |
| `JWT_SECRET` | Yes | ≥64 random chars |
| `DATABASE_URL` | Yes | from Render Postgres |
| `CORS_ORIGIN` | Yes | exact Netlify URL(s), comma-separated, e.g. `https://orionhrms.netlify.app` (no trailing slash) |
| `S3_BUCKET` | Yes | private bucket name |
| `AWS_REGION` | Yes | e.g. `ap-south-1` |
| `AWS_ACCESS_KEY_ID` | Yes | IAM user |
| `AWS_SECRET_ACCESS_KEY` | Yes | IAM secret |
| `OFFICE_LAT` / `OFFICE_LNG` / `OFFICE_RADIUS` | Optional | geofence |
| `TZ_NAME` | Optional | default `Asia/Kolkata` |
| `ADMIN_PASSWORD` | No | omit when DB already has users |

Do **not** set `ADMIN_PASSWORD` after migrating real data.

5. Keep **one** instance (enough for this app).

## AWS S3

1. Create a **private** bucket (block public access ON).
2. IAM user with policy allowing at least:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
    }
  ]
}
```

## Local development

Requires **Docker Desktop** (or any Postgres 16) for `DATABASE_URL`.

```bash
docker compose up -d
cp .env.example .env
# Ensure DATABASE_URL=postgres://orion:orion@localhost:5432/orion_hrms
# JWT_SECRET optional in development
# S3 optional locally — without S3_BUCKET, selfies go to ./photos (dev only)

npm install
npm start
# frontend:
npm run dev --prefix prototype
```

Optional: set S3 credentials locally to test cloud photo storage.

If Docker is not installed, install [Docker Desktop](https://www.docker.com/products/docker-desktop/) or point `DATABASE_URL` at any reachable Postgres instance.

## Migrate existing SQLite data (once)

From a machine that has the real `hrms.db` (and `photos/`):

```bash
# Postgres empty (no users)
set DATABASE_URL=postgres://orion:orion@localhost:5432/orion_hrms
# optional S3 for photo upload during migrate:
set S3_BUCKET=...
set AWS_REGION=...
set AWS_ACCESS_KEY_ID=...
set AWS_SECRET_ACCESS_KEY=...

node scripts/migrate-sqlite-to-postgres.js
```

Script refuses to run if Postgres already has users. Keep `hrms.db` as offline backup.

For Render: run migration against the **external** Postgres URL from a trusted machine, or use a one-off job — never commit secrets.

## Verify

```bash
curl -s https://YOUR-RENDER-SERVICE.onrender.com/api/health
```

Then open the Netlify site → login → People / Attendance.

## Notes

- Render free tier may **spin down** — first request after idle is slow (cold start).
- Camera/GPS need **HTTPS** (Netlify + Render provide this).
- Oracle/`ORACLE_DEPLOYMENT.md` remains valid for a single-VM SQLite deploy; this doc is the cloud split path.
