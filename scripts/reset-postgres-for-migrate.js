/**
 * Wipe app tables in the target Postgres so migrate-sqlite-to-postgres.js can run.
 * NON-REVERSIBLE for that database. Use only on empty/throwaway Render DBs before first real migrate.
 *
 *   $env:DATABASE_URL="postgresql://..."
 *   $env:PGSSL="require"
 *   node scripts/reset-postgres-for-migrate.js
 */
const { loadConfig } = require('../config')
const db = require('../db')

async function main() {
  const confirm = String(process.env.CONFIRM_RESET || '').toLowerCase()
  if (confirm !== 'yes') {
    console.error('Refusing to wipe DB. Re-run with CONFIRM_RESET=yes')
    process.exit(1)
  }

  let config
  try {
    config = loadConfig()
  } catch (e) {
    console.error(e.message || e)
    process.exit(1)
  }

  db.createPool(config.databaseUrl)
  console.log('Wiping public schema tables…')
  await db.query(`
    DROP TABLE IF EXISTS schema_migrations CASCADE;
    DROP TABLE IF EXISTS payroll CASCADE;
    DROP TABLE IF EXISTS punches CASCADE;
    DROP TABLE IF EXISTS leaves CASCADE;
    DROP TABLE IF EXISTS holidays CASCADE;
    DROP TABLE IF EXISTS sites CASCADE;
    DROP TABLE IF EXISTS users CASCADE;
  `)
  console.log('Done. Next: node scripts/migrate-sqlite-to-postgres.js')
  await db.close()
}

main().catch(async (e) => {
  console.error(e)
  try {
    await db.close()
  } catch (_) {}
  process.exit(1)
})
