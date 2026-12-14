# Orion HRMS (50 employees)

## Modern UI + API (development)
```bash
npm install
cd prototype && npm install && cd ..
# Terminal 1 — API
set ADMIN_PASSWORD=Admin@12345
set JWT_SECRET=orion-hrms-dev-secret-change-me
set OFFICE_LAT=28.6139
set OFFICE_LNG=77.2090
set OFFICE_RADIUS=200
npm run server
# Terminal 2 — React UI
npm run dev:web
```
Open http://localhost:5173 — Vite proxies `/api` to port 3000.

Demo logins (after first seed):
- Admin: `admin@orion-led.com` / `Admin@12345`
- Employees: `firstname.lastname@orion-led.com` / `Staff@12345`

## Production build
```bash
npm run build:web
npm run server
```
Serves `prototype/dist` from Express on port 3000.

## Field attendance
GPS needs HTTPS on phones. Punch requires selfie + location.

## Desktop app
```bash
HRMS_URL=https://<your-domain> npm run desktop
npm run dist
```

## Back up
Copy `hrms.db` and `photos/` daily. Leave quotas: `LV_CASUAL`, `LV_SICK`, `LV_EARNED`. Professional tax: `PT`.
