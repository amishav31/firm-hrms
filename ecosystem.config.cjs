/**
 * PM2 ecosystem for Orion HRMS (Oracle Ubuntu VM).
 *
 * Usage (on the VM, after code is in /opt/orion-hrms):
 *   cd /opt/orion-hrms
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup   # follow printed instructions for reboot persistence
 *
 * Secrets belong in /opt/orion-hrms/.env (chmod 600) — do not hardcode here.
 * Single instance only: SQLite is not safe with multiple writers.
 */
module.exports = {
  apps: [
    {
      name: 'orion-hrms',
      script: 'server.js',
      cwd: '/opt/orion-hrms',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '400M',
      kill_timeout: 10000,
      listen_timeout: 8000,
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
        TZ_NAME: 'Asia/Kolkata',
        // Prefer /opt/orion-hrms/.env for DATABASE_URL, JWT_SECRET, S3_*, CORS_ORIGIN.
        // Oracle/SQLite path (legacy): DB_PATH + PHOTOS_DIR — current app uses Postgres + S3.
      },
      // Do NOT put JWT_SECRET / DATABASE_URL / AWS keys here — use .env mode 600.
      error_file: '/var/log/orion-hrms/error.log',
      out_file: '/var/log/orion-hrms/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      time: true,
    },
  ],
}
