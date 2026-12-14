# Orion HRMS — Oracle Cloud Always Free Ubuntu Deployment Runbook

**Phase 3 — preparation only.** This document is the reproducible plan for deploying the existing application. It does **not** mean the app is deployed.

Related docs:
- Phase 1 backend hardening: [`DEPLOYMENT.md`](./DEPLOYMENT.md)
- Env template: [`.env.example`](./.env.example)
- PM2 config: [`ecosystem.config.cjs`](./ecosystem.config.cjs)

---

## 1. Architecture summary (what runs on the VM)

| Layer | Detail |
|---|---|
| Runtime | **Node.js 20 LTS** (engines: `>=20`; build native modules on the VM) |
| Process | Single Express process (`server.js`) — **one instance only** (SQLite) |
| Frontend | Vite build → `prototype/dist`, served by Express |
| Database | SQLite via `better-sqlite3` (native addon; compiles on install) |
| Photos | Local filesystem directory (`PHOTOS_DIR`) |
| Auth | JWT (`JWT_SECRET` ≥64 chars in production) |
| HTTPS | Prefer **Cloudflare Tunnel** → `http://127.0.0.1:3000` (no public 3000) |
| Process manager | **PM2** (not installed in Phase 3) |

Approximate local data sizes at prep time (will grow with selfies):
- `hrms.db` ≈ 50 KB (36 users / 1 punch / 0 leaves)
- `photos/` ≈ 1 file / ~42 KB

---

## 2. Oracle Always Free — what to verify in the console

Do **not** assume shape/size. In the **Oracle Cloud Console**, confirm:

| Check | Why |
|---|---|
| **Compute shape** (e.g. `VM.Standard.E2.1.Micro` AMD vs Ampere `VM.Standard.A1.Flex`) | **CPU architecture** must match native builds (`x86_64` vs `aarch64`). `better-sqlite3` must compile for that arch. |
| **OCPUs / RAM** | Always Free AMD micro is typically **1 OCPU / 1 GB RAM**. Ampere free tier allows up to **4 OCPU / 24 GB** shared across VMs — confirm *this* instance’s allocation. |
| **Boot volume size** | Always Free often **~47–200 GB** depending on shape generation — confirm free space for Node, `node_modules`, photos growth, backups. |
| **Image / OS** | Use **Ubuntu 22.04 LTS** or **24.04 LTS** (x86_64 or aarch64 matching the shape). |
| **VCN / subnet / public IP** | Needed for SSH and outbound Tunnel. Prefer no inbound 3000. |
| **Security List / NSG ingress** | SSH **22** from your IP. **Do not** open 3000 publicly if using Cloudflare Tunnel. Outbound HTTPS **443** required for Tunnel + `apt`/`npm`. |
| **SSH key** | You need a working key/user to administer the VM. |

### Resource guidance for this app

| Resource | Guidance |
|---|---|
| RAM | **1 GB is workable** for single-process Node + SQLite + small SPA; leave headroom — PM2 `max_memory_restart: 400M` for the app. Prefer **≥2 GB** if building the React app *on* the VM (Vite + TypeScript peak memory). |
| Disk | App + `node_modules` + build ≈ **300–600 MB**; photos grow with punches. Keep **≥5–10 GB free** for logs/backups. |
| Ports (host) | App listens **127.0.0.1:3000** (or all interfaces but firewalled). Tunnel uses outbound only. |
| CPU | Build `better-sqlite3` and `npm run build:web` are CPU-heavy once; steady-state load is low. |

**If RAM is 1 GB:** build the frontend on a laptop (`npm run build:web`) and upload `prototype/dist`, *or* add temporary swap before building on the VM.

---

## 3. Required Ubuntu packages and Node

### System packages

```bash
sudo apt-get update
sudo apt-get install -y \
  curl ca-certificates gnupg \
  build-essential python3 \
  sqlite3 \
  rsync
```

| Package | Purpose |
|---|---|
| `build-essential` | `gcc`/`g++`/`make` for `better-sqlite3` native compile |
| `python3` | node-gyp |
| `sqlite3` | CLI integrity checks / backups (`sqlite3 .backup`) |
| `rsync` | Safe sync of photos |
| `curl` | NodeSource / health checks |

Optional later: `cloudflared` (see Tunnel section).

### Node.js 20

```bash
# Example: NodeSource Node 20 (verify current NodeSource docs at install time)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # v20.x
npm -v
```

**Important:** Install dependencies **on the Linux VM** (`npm ci`). Do not copy Windows `node_modules` — `better-sqlite3` binaries are platform-specific.

Electron/`electron-builder` are **not** required on the VM (desktop packaging only). Prefer:

```bash
npm ci --omit=dev
npm install --prefix prototype
# TypeScript/Vite are prototype devDependencies — needed to build on VM:
npm install --prefix prototype   # installs prototype deps including build toolchain
npm run build:web
```

If you upload a prebuilt `prototype/dist`, you can skip the prototype toolchain on the VM.

---

## 4. Directory layout, user, and permissions

```text
/opt/orion-hrms/                 # application (code, node_modules, .env)
/var/lib/orion-hrms/             # persistent data (survives code deploys)
  hrms.db
  photos/
/var/log/orion-hrms/             # PM2 app logs
```

### Dedicated service user (recommended)

```bash
sudo useradd --system --home /opt/orion-hrms --shell /usr/sbin/nologin orion
sudo mkdir -p /opt/orion-hrms /var/lib/orion-hrms/photos /var/log/orion-hrms
sudo chown -R orion:orion /opt/orion-hrms /var/lib/orion-hrms /var/log/orion-hrms
sudo chmod 750 /opt/orion-hrms /var/lib/orion-hrms /var/log/orion-hrms
sudo chmod 750 /var/lib/orion-hrms/photos
```

| Path | Owner | Mode | Notes |
|---|---|---|---|
| `/opt/orion-hrms` | `orion:orion` | `750` | App code |
| `/opt/orion-hrms/.env` | `orion:orion` | `600` | Secrets |
| `/var/lib/orion-hrms` | `orion:orion` | `750` | Data root |
| `/var/lib/orion-hrms/hrms.db` | `orion:orion` | `640` | After migrate |
| `/var/lib/orion-hrms/photos` | `orion:orion` | `750` | Selfie store |
| `/var/log/orion-hrms` | `orion:orion` | `750` | Logs |

PM2 should run as `orion` (or root with `uid`/`gid` — prefer dedicated user + `pm2 start` under that user, or systemd drop-in). Simplest ops path: install PM2 globally, configure startup for the `orion` user.

---

## 5. Production environment

Copy `.env.example` → `/opt/orion-hrms/.env` and set real values. **Never commit secrets.**

Minimum production `.env` shape (placeholders only):

```bash
NODE_ENV=production
PORT=3000

# Generate ON THE VM or a secure machine — ≥64 hex chars:
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=PASTE_64_PLUS_CHAR_RANDOM_SECRET_HERE

# Omit ADMIN_PASSWORD when migrating a real non-empty database
# ADMIN_PASSWORD=   # first-run empty DB only

DB_PATH=/var/lib/orion-hrms/hrms.db
PHOTOS_DIR=/var/lib/orion-hrms/photos

OFFICE_LAT=28.6139
OFFICE_LNG=77.2090
OFFICE_RADIUS=200
TZ_NAME=Asia/Kolkata
```

Phase 1 validation: production refuses missing/weak/placeholder `JWT_SECRET`.  
Migrating the existing DB: **do not** set `ADMIN_PASSWORD` (users table is not empty; bootstrap will not run).

`ecosystem.config.cjs` sets `NODE_ENV`, `PORT`, `DB_PATH`, `PHOTOS_DIR`, `TZ_NAME` defaults; **JWT_SECRET must come from `.env`**.

---

## 6. PM2

Config file: [`ecosystem.config.cjs`](./ecosystem.config.cjs)

```bash
sudo npm install -g pm2
# as user orion (or with proper ownership):
cd /opt/orion-hrms
pm2 start ecosystem.config.cjs
pm2 status
pm2 logs orion-hrms --lines 50
pm2 save
pm2 startup
# run the command pm2 prints (systemd) so processes restore on reboot
```

Constraints:
- **`instances: 1` / `fork`** — never cluster mode with SQLite.
- `max_memory_restart: 400M` — restart if leak/growth on small VMs.
- Logs → `/var/log/orion-hrms/`.

---

## 7. Cloudflare Tunnel (preferred HTTPS)

### Why Tunnel

- Browser **camera** and **precise geolocation** require a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) (**HTTPS** or localhost).
- Tunnel gives HTTPS without opening port 3000 on the Oracle Security List.
- Origin stays on loopback: `http://127.0.0.1:3000`.

### How it connects

```text
Internet (HTTPS) → Cloudflare edge → cloudflared (on VM) → http://127.0.0.1:3000 (Express)
```

1. Create a Tunnel in Cloudflare Zero Trust / dashboard.
2. Install `cloudflared` on the Ubuntu VM.
3. Route a hostname (e.g. `hrms.example.com`) to the tunnel service `http://127.0.0.1:3000`.
4. Cloudflare terminates TLS; origin can stay HTTP on localhost.

### Firewall / ports

| Direction | Port | Required? |
|---|---|---|
| Inbound SSH | 22 | Yes (admin), restrict source IP |
| Inbound 3000 | — | **No** (keep closed) |
| Inbound 80/443 | — | Not required for Tunnel |
| Outbound 443 | — | **Yes** (`cloudflared`, apt, npm) |

### Hostname / HTTPS

- Add DNS CNAME for your hostname to the tunnel (Cloudflare UI does this when you attach a public hostname).
- Users visit `https://hrms.example.com` — Express sees Host header; app uses same-origin `/api`.
- Ensure `trust proxy` remains enabled (already set in `server.js`) so rate-limit / IP behave behind Cloudflare.

### Camera / GPS

After HTTPS is live, re-test punch on a **physical phone**. HTTP public URLs will fail or degrade permissions.

---

## 8. Database and photos migration plan

**Never run seed scripts on the destination.** Destination already has / will receive the **real** DB.

### A. On the source (Windows laptop) — backup first

1. Stop the local API so SQLite is quiet (no open writers).
2. Copy cold files:

```powershell
# PowerShell example (adjust paths)
New-Item -ItemType Directory -Force backup\orion-$(Get-Date -Format yyyyMMdd-HHmm) | Out-Null
Copy-Item hrms.db backup\orion-*\hrms.db
if (Test-Path photos) { Copy-Item photos backup\orion-*\photos -Recurse }
```

3. Verify backup with Node/`sqlite3` integrity and counts (expect ~36 users, 1 punch, 0 leaves unless data changed).

### B. Final cutover copy

1. Announce maintenance; stop local app.
2. Recopy `hrms.db` (+ `-wal`/`-shm` if present — prefer clean shutdown so WAL is checkpointed).
3. Recopy `photos/`.
4. Transfer to VM with `scp`/`rsync` into a staging dir, e.g. `/tmp/orion-migrate/`.

### C. On the VM — install into persistent paths

```bash
sudo systemctl stop cloudflared 2>/dev/null || true
# stop app if already running
pm2 stop orion-hrms 2>/dev/null || true

sudo -u orion cp -a /tmp/orion-migrate/hrms.db /var/lib/orion-hrms/hrms.db
sudo -u orion rsync -a /tmp/orion-migrate/photos/ /var/lib/orion-hrms/photos/
sudo chown orion:orion /var/lib/orion-hrms/hrms.db
sudo chmod 640 /var/lib/orion-hrms/hrms.db
```

### D. Verify

```bash
sqlite3 /var/lib/orion-hrms/hrms.db 'PRAGMA integrity_check;'
sqlite3 /var/lib/orion-hrms/hrms.db 'SELECT COUNT(*) AS users FROM users;'
sqlite3 /var/lib/orion-hrms/hrms.db 'SELECT COUNT(*) AS punches FROM punches;'
sqlite3 /var/lib/orion-hrms/hrms.db 'SELECT COUNT(*) AS leaves FROM leaves;'
ls -la /var/lib/orion-hrms/photos | head
```

Start app; `curl -s http://127.0.0.1:3000/api/health`; admin login; spot-check an employee selfie URL if photos exist.

### E. Rollback

1. `pm2 stop orion-hrms`
2. Restore previous `/var/lib/orion-hrms/hrms.db` and `photos/` from the VM-side backup taken *before* overwrite.
3. `pm2 start orion-hrms`
4. Keep the laptop backup until the new system is trusted for several days.

---

## 9. Step-by-step deployment runbook

Legend: **[OCI]** = Oracle Cloud Console / network; **[VM]** = SSH on Ubuntu; **[LOCAL]** = laptop; **[CF]** = Cloudflare dashboard.

### 1. Prepare Ubuntu — **[OCI]** + **[VM]**
- **[OCI]** Create/select Always Free VM, Ubuntu 22.04/24.04, note arch (AMD/ARM), attach SSH key, assign public IP, open **SSH 22** only (from your IP).
- **[VM]** `sudo apt-get update && sudo apt-get upgrade -y`

### 2. Install Node.js 20 — **[VM]**
- Install via NodeSource (or nvm); confirm `node -v` is v20.x.

### 3. Install build dependencies — **[VM]**
- `build-essential`, `python3`, `sqlite3`, `rsync` (see §3).

### 4. Create directories and user — **[VM]**
- Create `orion` user; `/opt/orion-hrms`, `/var/lib/orion-hrms/photos`, `/var/log/orion-hrms` with ownership/permissions (§4).

### 5. Upload application code — **[LOCAL]** → **[VM]**
- Upload repo **without** Windows `node_modules`, without `.env`, preferably without local `hrms.db` into `/opt` (data goes to `/var/lib`).
- Example: `rsync -avz --exclude node_modules --exclude prototype/node_modules --exclude .env --exclude hrms.db --exclude photos ./ orion@VM:/opt/orion-hrms/`

### 6. Install dependencies — **[VM]**
```bash
cd /opt/orion-hrms
sudo -u orion npm ci --omit=dev
sudo -u orion npm install --prefix prototype
```

### 7. Build React — **[VM]** or **[LOCAL]**
```bash
sudo -u orion npm run build:web
test -f /opt/orion-hrms/prototype/dist/index.html
```
On 1 GB RAM VMs, build **[LOCAL]** and upload `prototype/dist`.

### 8. Configure production environment — **[VM]**
- Create `/opt/orion-hrms/.env` (mode `600`) with `JWT_SECRET`, paths, office coords (§5).
- **Do not** use `ADMIN_PASSWORD` when importing the real DB.

### 9. Migrate database and photos — **[LOCAL]** + **[VM]**
- Follow §8. Verify counts/integrity. **No seeds.**

### 10. Configure PM2 — **[VM]**
```bash
sudo npm install -g pm2
cd /opt/orion-hrms
sudo -u orion pm2 start ecosystem.config.cjs
sudo -u orion pm2 save
# pm2 startup for user orion — follow printed systemd instructions
curl -s http://127.0.0.1:3000/api/health
```

### 11. Configure Cloudflare Tunnel — **[CF]** + **[VM]**
- Create tunnel; install/run `cloudflared` as a service; map hostname → `http://127.0.0.1:3000`.
- **[OCI]** Confirm Security List still has **no** public 3000.

### 12. Verify HTTPS — **[LOCAL]** / phone browser
- Open `https://your-hostname/`; padlock; `/api/health` via HTTPS.

### 13. Verify login and employee access
- Admin + employee login; People list; no credential files publicly reachable.

### 14. Verify attendance
- Punch with selfie + GPS on a **phone over HTTPS**.

### 15. Automated backups — **[VM]**
Example daily cron (as `orion`):

```bash
# /var/lib/orion-hrms/backup.sh — customize; store off-box weekly
STAMP=$(date +%Y%m%d)
DIR=/var/lib/orion-hrms/backups/$STAMP
mkdir -p "$DIR"
sqlite3 /var/lib/orion-hrms/hrms.db ".backup '$DIR/hrms.db'"
rsync -a /var/lib/orion-hrms/photos/ "$DIR/photos/"
# prune old backups; copy critical backups off the VM
```

---

## 10. Exact command checklist (condensed)

```bash
# --- on Ubuntu VM after SSH ---
sudo apt-get update
sudo apt-get install -y build-essential python3 sqlite3 rsync curl ca-certificates
# install Node 20 (NodeSource or equivalent)
node -v

sudo useradd --system --home /opt/orion-hrms --shell /usr/sbin/nologin orion || true
sudo mkdir -p /opt/orion-hrms /var/lib/orion-hrms/photos /var/log/orion-hrms
sudo chown -R orion:orion /opt/orion-hrms /var/lib/orion-hrms /var/log/orion-hrms

# after code upload:
cd /opt/orion-hrms
sudo -u orion npm ci --omit=dev
sudo -u orion npm install --prefix prototype
sudo -u orion npm run build:web

# create .env (JWT_SECRET ≥64), then migrate DB/photos into /var/lib/orion-hrms

sudo npm install -g pm2
sudo -u orion pm2 start /opt/orion-hrms/ecosystem.config.cjs
sudo -u orion pm2 save
curl -s http://127.0.0.1:3000/api/health
```

---

## 11. Remaining blockers (manual)

| Item | Status |
|---|---|
| Provision / select Always Free VM + confirm shape/RAM/disk/arch | REQUIRES MANUAL ACTION **[OCI]** |
| Generate and store production `JWT_SECRET` | REQUIRES MANUAL ACTION |
| Upload code + migrate real `hrms.db` / `photos` | REQUIRES MANUAL ACTION |
| Install & start PM2 + reboot persistence | REQUIRES MANUAL ACTION |
| Cloudflare account, Tunnel, DNS hostname | REQUIRES MANUAL ACTION **[CF]** |
| OCI Security List: SSH only; no public 3000 | REQUIRES MANUAL ACTION **[OCI]** |
| Phone punch test under HTTPS | REQUIRES MANUAL ACTION |
| Off-box backup destination | REQUIRES MANUAL ACTION |
| Admin password knowledge for post-deploy login test | REQUIRES MANUAL ACTION |

**This phase does not deploy the application.**
