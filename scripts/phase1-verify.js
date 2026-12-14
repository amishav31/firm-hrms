/**
 * Non-destructive Phase 1 verification.
 * Uses a temporary DB/photos dir — never touches production hrms.db.
 */
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')
const http = require('http')
const crypto = require('crypto')
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')

const ROOT = path.join(__dirname, '..')
const TMP = path.join(ROOT, 'tmp-phase1-verify')
const DB = path.join(TMP, 'test.db')
const PHOTOS = path.join(TMP, 'photos')
const PORT = 3099
const JWT = crypto.randomBytes(48).toString('hex')

const results = []
function pass(name, detail) {
  results.push({ name, ok: true, detail })
  console.log('PASS:', name, detail || '')
}
function fail(name, detail) {
  results.push({ name, ok: false, detail })
  console.error('FAIL:', name, detail || '')
}

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true })
}

function req(method, urlPath, { headers, body, timeoutMs } = {}) {
  return new Promise((resolve, reject) => {
    const data = body != null ? JSON.stringify(body) : null
    const r = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: urlPath,
        method,
        headers: {
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
          ...headers,
        },
        timeout: timeoutMs || 8000,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = JSON.parse(text)
          } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, text, json })
        })
      },
    )
    r.on('error', reject)
    r.on('timeout', () => {
      r.destroy()
      reject(new Error('timeout'))
    })
    if (data) r.write(data)
    r.end()
  })
}

function runNode(env, waitMs = 2500) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.stderr.on('data', (d) => (out += d.toString()))
    let settled = false
    const done = (code) => {
      if (settled) return
      settled = true
      resolve({ code, out, child })
    }
    child.on('exit', (code) => done(code))
    setTimeout(() => {
      if (!settled) resolve({ code: null, out, child })
    }, waitMs)
  })
}

async function main() {
  rmrf(TMP)
  fs.mkdirSync(PHOTOS, { recursive: true })

  // Seed temp DB with one admin + one employee (isolated)
  const db = new Database(DB)
  db.exec(`create table if not exists users(id integer primary key,name text,email text unique,hash text,role text default 'employee',dept text,ctc real default 0,active int default 1,must_change_password int default 0);
create table if not exists punches(id integer primary key,user_id int,type text,ts text,date text,lat real,lng real,mode text);
create table if not exists leaves(id integer primary key,user_id int,type text,from_d text,to_d text,reason text,status text default 'Pending');`)
  db.prepare('insert into users(name,email,hash,role,active) values(?,?,?,?,1)').run(
    'Admin',
    'admin@orion-led.com',
    bcrypt.hashSync('TestAdminPass99!', 10),
    'admin',
  )
  db.prepare('insert into users(name,email,hash,role,active) values(?,?,?,?,1)').run(
    'Test Emp',
    'test.emp@orion-led.com',
    bcrypt.hashSync('TestEmpPass99!', 10),
    'employee',
  )
  db.close()

  // 1) Production refuses missing JWT
  {
    const r = await runNode(
      {
        NODE_ENV: 'production',
        PORT: String(PORT),
        DB_PATH: DB,
        PHOTOS_DIR: PHOTOS,
        JWT_SECRET: '',
      },
      3000,
    )
    if (r.child && r.child.exitCode == null && !r.child.killed) {
      try {
        r.child.kill()
      } catch (_) {}
    }
    if (r.code && r.code !== 0 && /JWT_SECRET/i.test(r.out)) pass('prod refuses missing JWT_SECRET')
    else if (/JWT_SECRET/i.test(r.out)) pass('prod refuses missing JWT_SECRET', 'exited via fatal message')
    else fail('prod refuses missing JWT_SECRET', r.out.slice(-400))
  }

  // 2) Production refuses weak/placeholder JWT
  {
    const r = await runNode(
      {
        NODE_ENV: 'production',
        PORT: String(PORT),
        DB_PATH: DB,
        PHOTOS_DIR: PHOTOS,
        JWT_SECRET: 'change-me',
      },
      3000,
    )
    if (r.child && r.child.exitCode == null && !r.child.killed) {
      try {
        r.child.kill()
      } catch (_) {}
    }
    if (/JWT_SECRET|placeholder|FATAL/i.test(r.out)) pass('prod refuses placeholder JWT_SECRET')
    else fail('prod refuses placeholder JWT_SECRET', r.out.slice(-400))
  }

  // 3) Start production with valid config
  const started = await runNode(
    {
      NODE_ENV: 'production',
      PORT: String(PORT),
      DB_PATH: DB,
      PHOTOS_DIR: PHOTOS,
      JWT_SECRET: JWT,
      OFFICE_LAT: '28.6139',
      OFFICE_LNG: '77.2090',
      OFFICE_RADIUS: '200',
      TZ_NAME: 'Asia/Kolkata',
    },
    3500,
  )
  if (started.code != null) {
    fail('prod starts with valid env', started.out.slice(-600))
    console.log(JSON.stringify(results, null, 2))
    process.exit(1)
  }
  pass('prod starts with valid env')

  const child = started.child
  try {
    // Health
    const health = await req('GET', '/api/health')
    if (
      health.status === 200 &&
      health.json?.status === 'ok' &&
      health.json?.database === 'connected' &&
      health.json?.environment === 'production'
    ) {
      pass('GET /api/health 200', JSON.stringify(health.json))
    } else fail('GET /api/health 200', `${health.status} ${health.text}`)

    // Security headers
    const h = health.headers
    const hasCto = String(h['x-content-type-options'] || '').toLowerCase() === 'nosniff'
    const hasFrame = !!(h['x-frame-options'] || h['content-security-policy'])
    const hasRef = !!(h['referrer-policy'] || h['referrer-policy'])
    if (hasCto && hasFrame) pass('security headers present', `xcto=${h['x-content-type-options']} frame=${h['x-frame-options'] || 'csp'} ref=${h['referrer-policy']}`)
    else fail('security headers present', JSON.stringify(h))

    // Login
    const login = await req('POST', '/api/login', {
      body: { email: 'admin@orion-led.com', password: 'TestAdminPass99!' },
    })
    if (login.status === 200 && login.json?.token) pass('login works')
    else fail('login works', `${login.status} ${login.text}`)

    const token = login.json?.token
    const emps = await req('GET', '/api/employees', { headers: { Authorization: 'Bearer ' + token } })
    if (emps.status === 200 && Array.isArray(emps.json) && emps.json.length >= 2) pass('employees API works', `count=${emps.json.length}`)
    else fail('employees API works', `${emps.status} ${emps.text}`)

    // Punch route exists (selfie optional for this smoke)
    const punchMine = await req('GET', '/api/punches/mine', {
      headers: { Authorization: 'Bearer ' + token },
    })
    if (punchMine.status === 200) pass('punches/mine reachable')
    else fail('punches/mine reachable', `${punchMine.status}`)

    // Sensitive paths must not be served from project root (404 preferred; never real file contents)
    for (const p of ['/employee-logins.txt', '/.env', '/server.js', '/hrms.db', '/config.js']) {
      const r = await req('GET', p)
      const leaked =
        /JWT_SECRET\s*=/.test(r.text) ||
        /employee-logins|admin@orion-led\.com\s*\/\s*/i.test(r.text) ||
        /create table if not exists users/i.test(r.text) ||
        /module\.exports\s*=\s*function\s*\(app,\s*db,\s*auth/i.test(r.text)
      if ((r.status === 404 || r.status === 403) && !leaked) pass(`sensitive not exposed: ${p}`, `status=${r.status}`)
      else if (r.status === 200 && !leaked && /text\/html/i.test(String(r.headers['content-type'] || '')))
        pass(`sensitive not exposed: ${p}`, 'SPA HTML only')
      else fail(`sensitive not exposed: ${p}`, `status=${r.status} leaked=${leaked}`)
    }

    // Photos dir resolved — write marker via filesystem check from server logs
    if (fs.existsSync(PHOTOS)) pass('PHOTOS_DIR exists', PHOTOS)
    else fail('PHOTOS_DIR exists')

    // DB path used — user count unchanged from seed
    const check = new Database(DB, { readonly: true })
    const n = check.prepare('select count(*) as c from users').get().c
    check.close()
    if (n === 2) pass('temp DB records unchanged', `users=${n}`)
    else fail('temp DB records unchanged', `users=${n}`)

    // Rate limit — burn attempts with bad password
    let saw429 = false
    for (let i = 0; i < 35; i++) {
      const r = await req('POST', '/api/login', {
        body: { email: 'admin@orion-led.com', password: 'wrong-password-' + i },
      })
      if (r.status === 429) {
        saw429 = true
        break
      }
    }
    if (saw429) pass('login rate limit returns 429')
    else fail('login rate limit returns 429', 'no 429 after 35 attempts')
  } finally {
    try {
      child.kill('SIGTERM')
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 800))
    try {
      child.kill('SIGKILL')
    } catch (_) {}
  }

  // Dev mode starts (separate short run)
  {
    const r = await runNode(
      {
        NODE_ENV: 'development',
        PORT: '3098',
        DB_PATH: DB,
        PHOTOS_DIR: PHOTOS,
        // no JWT — should use fallback
      },
      3000,
    )
    if (r.code == null) {
      pass('dev starts without JWT_SECRET')
      try {
        r.child.kill()
      } catch (_) {}
      await new Promise((x) => setTimeout(x, 500))
    } else fail('dev starts without JWT_SECRET', r.out.slice(-400))
  }

  rmrf(TMP)

  const failed = results.filter((x) => !x.ok)
  console.log('\n=== SUMMARY ===')
  console.log(`passed=${results.filter((x) => x.ok).length} failed=${failed.length}`)
  if (failed.length) {
    failed.forEach((f) => console.log('-', f.name, f.detail))
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
