/**
 * Postgres pool + helpers (async replacements for better-sqlite3 sync API).
 */
const { Pool } = require('pg')
const fs = require('fs')
const path = require('path')
const log = require('./logger')

let pool = null

function toPg(sql) {
  let i = 0
  return sql.replace(/\?/g, () => `$${++i}`)
}

function resolveSsl(databaseUrl) {
  const flag = String(process.env.PGSSL || '').toLowerCase()
  if (flag === 'disable' || flag === 'false') return false
  if (flag === 'require' || flag === 'true' || flag === '1') {
    return { rejectUnauthorized: false }
  }
  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
    return { rejectUnauthorized: false }
  }
  // Render (and similar) external URLs require TLS even from local migrate scripts
  if (/render\.com|sslmode=require/i.test(databaseUrl || '')) {
    return { rejectUnauthorized: false }
  }
  return undefined
}

function createPool(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('FATAL: DATABASE_URL is required')
  }
  pool = new Pool({
    connectionString: databaseUrl,
    ssl: resolveSsl(databaseUrl),
    max: +(process.env.PG_POOL_MAX || 10),
  })
  pool.on('error', (err) => {
    log.error('Unexpected Postgres pool error', { message: err.message })
  })
  return pool
}

function getPool() {
  if (!pool) throw new Error('Database pool not initialized')
  return pool
}

async function query(sql, params = []) {
  return getPool().query(toPg(sql), params)
}

async function get(sql, params = []) {
  const r = await query(sql, params)
  return r.rows[0] || null
}

async function all(sql, params = []) {
  const r = await query(sql, params)
  return r.rows
}

async function run(sql, params = []) {
  return query(sql, params)
}

async function migrate() {
  const client = await getPool().connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)
    const dir = path.join(__dirname, 'migrations')
    if (!fs.existsSync(dir)) return
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
    for (const file of files) {
      const id = file
      const exists = await client.query('SELECT 1 FROM schema_migrations WHERE id = $1', [id])
      if (exists.rowCount) continue
      const sql = fs.readFileSync(path.join(dir, file), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations(id) VALUES ($1)', [id])
        await client.query('COMMIT')
        log.info('Applied migration', { id })
      } catch (e) {
        await client.query('ROLLBACK')
        throw e
      }
    }
  } finally {
    client.release()
  }
}

async function close() {
  if (pool) {
    await pool.end()
    pool = null
  }
}

module.exports = {
  createPool,
  getPool,
  query,
  get,
  all,
  run,
  migrate,
  close,
}
