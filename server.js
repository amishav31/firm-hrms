const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const path = require('path')
const fs = require('fs')
const helmet = require('helmet')
const cors = require('cors')
const { rateLimit } = require('express-rate-limit')
const { loadConfig } = require('./config')
const log = require('./logger')
const db = require('./db')
const { initStorage } = require('./storage')

let config
try {
  config = loadConfig()
} catch (e) {
  console.error(e.message || e)
  process.exit(1)
}

const SECRET = config.jwtSecret
const TZ = config.tzName

async function main() {
  db.createPool(config.databaseUrl)
  initStorage({
    isProduction: config.isProduction,
    s3Bucket: config.s3Bucket,
    awsRegion: config.awsRegion,
    awsAccessKeyId: config.awsAccessKeyId,
    awsSecretAccessKey: config.awsSecretAccessKey,
    photosDir: config.photosDir,
  })

  await db.migrate()

  log.info('Orion HRMS starting', {
    env: config.nodeEnv,
    port: config.port,
    database: 'postgres',
    s3: !!config.s3Bucket,
    cors: config.corsOrigin.length ? config.corsOrigin : '(same-origin / none)',
  })

  // First-run admin bootstrap ONLY when users table is empty
  const anyUser = await db.get('select 1 as ok from users limit 1')
  if (!anyUser) {
    const pw = config.adminPassword || crypto.randomBytes(8).toString('hex')
    await db.run('insert into users(name,email,hash,role) values(?,?,?,?)', [
      'Admin',
      'admin@orion-led.com',
      bcrypt.hashSync(pw, 10),
      'admin',
    ])
    log.info('FIRST RUN: created admin@orion-led.com (password printed once; change immediately)')
    console.log('FIRST RUN ADMIN LOGIN: admin@orion-led.com /', pw)
  }

  const OFF = config.office
  const rad = (x) => (x * Math.PI) / 180
  function dist(a, b, c, d) {
    const h =
      Math.sin(rad(c - a) / 2) ** 2 +
      Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2
    return 2 * 6371e3 * Math.asin(Math.sqrt(h))
  }
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })

  const app = express()
  app.set('trust proxy', 1)

  // Netlify (or other) frontend on a different origin needs CORS + cross-origin resource policy
  const corsOrigins = config.corsOrigin.length
    ? config.corsOrigin
    : config.isProduction
      ? []
      : true
  if (corsOrigins === true || (Array.isArray(corsOrigins) && corsOrigins.length)) {
    app.use(
      cors({
        origin: corsOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      }),
    )
  } else {
    log.warn('CORS_ORIGIN unset in production — browser logins from Netlify will fail')
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
          'img-src': ["'self'", 'data:', 'blob:'],
          'connect-src': ["'self'"],
          'media-src': ["'self'", 'blob:'],
          'worker-src': ["'self'", 'blob:'],
          'frame-ancestors': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      // Required when SPA is on Netlify and API on Render
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  )

  app.use(express.json({ limit: '1mb' }))

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Try again later.' },
  })

  const auth =
    (role) =>
    (req, res, next) => {
      try {
        const u = jwt.verify((req.headers.authorization || '').slice(7), SECRET)
        if (role && u.role !== role) return res.status(403).json({ error: 'Forbidden' })
        req.user = u
        next()
      } catch (e) {
        res.status(401).json({ error: 'Login required' })
      }
    }

  app.get('/api/health', async (req, res) => {
    try {
      await db.get('select 1 as ok')
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        database: 'connected',
        environment: config.nodeEnv,
      })
    } catch (e) {
      log.error('Health check failed — database unavailable')
      res.status(503).json({
        status: 'unavailable',
        timestamp: new Date().toISOString(),
        database: 'error',
        environment: config.nodeEnv,
      })
    }
  })

  app.post('/api/login', authLimiter, async (req, res) => {
    try {
      const email = String(req.body.email || '')
        .trim()
        .toLowerCase()
      const u = await db.get('select * from users where email=? and active=1', [email])
      if (!u || !bcrypt.compareSync(String(req.body.password || ''), u.hash)) {
        log.warn('Authentication failed', { email: email || '(empty)', ip: req.ip })
        return res.status(401).json({ error: 'Invalid credentials' })
      }
      res.json({
        token: jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '12h' }),
        name: u.name,
        role: u.role,
        mustChangePassword: !!u.must_change_password,
      })
    } catch (e) {
      log.error('Login error', { message: e.message })
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/me/password', authLimiter, auth(), async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {}
      if (!newPassword || String(newPassword).length < 8)
        return res.status(400).json({ error: 'New password must be at least 8 characters' })
      const u = await db.get('select * from users where id=? and active=1', [req.user.id])
      if (!u) return res.status(404).json({ error: 'User not found' })
      if (!currentPassword || !bcrypt.compareSync(String(currentPassword), u.hash)) {
        log.warn('Password change failed — bad current password', { userId: req.user.id })
        return res.status(400).json({ error: 'Current password is incorrect' })
      }
      if (String(currentPassword) === String(newPassword))
        return res.status(400).json({ error: 'New password must be different from current password' })
      await db.run('update users set hash=?, must_change_password=0 where id=?', [
        bcrypt.hashSync(String(newPassword), 10),
        u.id,
      ])
      log.info('Password updated', { userId: u.id })
      res.json({ ok: true })
    } catch (e) {
      log.error('Password change error', { message: e.message })
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/punches/mine', auth(), async (req, res) => {
    try {
      res.json(
        await db.all('select type,ts,mode from punches where user_id=? order by id desc limit 30', [
          req.user.id,
        ]),
      )
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/punches', auth('admin'), async (req, res) => {
    try {
      res.json(
        await db.all(
          'select p.type,p.ts,p.mode,p.lat,p.lng,u.name from punches p join users u on u.id=p.user_id where p.date=? order by p.id desc',
          [req.query.date || today()],
        ),
      )
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/report', auth('admin'), async (req, res) => {
    try {
      const m = String(req.query.month || today().slice(0, 7))
      res.json(
        await db.all(
          `select u.name,u.dept,
            count(distinct p.date) as days_present,
            count(*) filter (where p.mode='field' and p.type='in') as field_days
          from users u
          left join punches p on p.user_id=u.id and p.type='in' and substr(p.date,1,7)=?
          where u.active=1 and u.role='employee'
          group by u.id, u.name, u.dept`,
          [m],
        ),
      )
    } catch (e) {
      log.error('Report error', { message: e.message })
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/employees', auth('admin'), async (req, res) => {
    try {
      res.json(
        await db.all(
          'select id,name,email,role,dept,designation,nationality,gender,dob,doj,marital_status,guardian_name,mobile,ctc,active from users order by name',
        ),
      )
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.post('/api/employees', auth('admin'), async (req, res) => {
    const b = req.body || {}
    const {
      name,
      email,
      password,
      dept,
      ctc,
      role,
      designation,
      nationality,
      gender,
      dob,
      doj,
      marital_status,
      guardian_name,
      mobile,
    } = b
    if (!name || !email || !password || password.length < 8)
      return res.status(400).json({ error: 'Name, email and 8+ char password required' })
    const des = designation || dept || ''
    try {
      await db.run(
        `insert into users(name,email,hash,role,dept,ctc,designation,nationality,gender,dob,doj,marital_status,guardian_name,mobile)
        values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          name,
          email.toLowerCase(),
          bcrypt.hashSync(password, 10),
          role === 'admin' ? 'admin' : 'employee',
          des,
          +ctc || 0,
          des,
          nationality || '',
          gender || '',
          dob || null,
          doj || null,
          marital_status || '',
          guardian_name || '',
          mobile || '',
        ],
      )
      res.json({ ok: true })
    } catch (e) {
      res.status(400).json({ error: 'Email already exists' })
    }
  })

  app.put('/api/employees/:id', auth('admin'), async (req, res) => {
    try {
      const id = +req.params.id
      const u = await db.get('select * from users where id=?', [id])
      if (!u) return res.status(404).json({ error: 'Employee not found' })
      const b = req.body || {}
      const name = String(b.name || u.name).trim()
      const email = String(b.email || u.email)
        .trim()
        .toLowerCase()
      if (!name || !email) return res.status(400).json({ error: 'Name and email required' })
      const des = String(
        b.designation != null ? b.designation : b.dept != null ? b.dept : u.designation || u.dept || '',
      ).trim()
      const ctc = b.ctc != null ? +b.ctc : u.ctc
      await db.run(
        `update users set name=?,email=?,dept=?,designation=?,nationality=?,gender=?,dob=?,doj=?,
         marital_status=?,guardian_name=?,aadhaar='',pan='',mobile=?,ctc=? where id=?`,
        [
          name,
          email,
          des,
          des,
          b.nationality != null ? String(b.nationality) : u.nationality || '',
          b.gender != null ? String(b.gender) : u.gender || '',
          b.dob != null ? b.dob || null : u.dob,
          b.doj != null ? b.doj || null : u.doj,
          b.marital_status != null ? String(b.marital_status) : u.marital_status || '',
          b.guardian_name != null ? String(b.guardian_name) : u.guardian_name || '',
          b.mobile != null ? String(b.mobile) : u.mobile || '',
          Number.isFinite(ctc) ? ctc : 0,
          id,
        ],
      )
      if (b.password && String(b.password).length >= 8) {
        await db.run('update users set hash=?, must_change_password=1 where id=?', [
          bcrypt.hashSync(String(b.password), 10),
          id,
        ])
      }
      if (b.active != null && id !== req.user.id) {
        await db.run('update users set active=? where id=?', [b.active ? 1 : 0, id])
      }
      res.json({ ok: true })
    } catch (e) {
      res.status(400).json({ error: 'Email already exists or update failed' })
    }
  })

  app.delete('/api/employees/:id', auth('admin'), async (req, res) => {
    try {
      await db.run('update users set active=0 where id=? and id!=?', [req.params.id, req.user.id])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.get('/api/leaves', auth(), async (req, res) => {
    try {
      if (req.user.role === 'admin') {
        res.json(
          await db.all(
            'select l.*,u.name from leaves l join users u on u.id=l.user_id order by l.id desc',
          ),
        )
      } else {
        res.json(
          await db.all(
            'select l.*,u.name from leaves l join users u on u.id=l.user_id where l.user_id=? order by l.id desc',
            [req.user.id],
          ),
        )
      }
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  app.put('/api/leaves/:id', auth('admin'), async (req, res) => {
    try {
      if (!['Approved', 'Rejected'].includes(req.body.status)) return res.sendStatus(400)
      await db.run('update leaves set status=? where id=?', [req.body.status, req.params.id])
      res.json({ ok: true })
    } catch (e) {
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  require('./extra')(app, db, auth, today, dist, OFF, {
    maxGeoAcc: config.maxGeoAcc,
    tzName: TZ,
  })

  const distDir = path.join(__dirname, 'prototype', 'dist')
  const legacyPublic = path.join(__dirname, 'public')
  const staticRoot = fs.existsSync(distDir) ? distDir : legacyPublic
  app.use(
    express.static(staticRoot, {
      dotfiles: 'deny',
      index: ['index.html'],
      fallthrough: true,
    }),
  )
  app.get(/^(?!\/api).*/, (req, res) => {
    const base = path.basename(req.path || '').toLowerCase()
    const ext = path.extname(base).toLowerCase() || (base.startsWith('.') ? base : '')
    const blockedExt = new Set([
      '.env',
      '.db',
      '.sql',
      '.bak',
      '.log',
      '.txt',
      '.md',
      '.js',
      '.cjs',
      '.mjs',
      '.json',
      '.pem',
      '.key',
      '.crt',
    ])
    const blockedNames = new Set(['.env', '.env.local', '.env.production', 'employee-logins.txt', 'hrms.db'])
    if ((ext && blockedExt.has(ext)) || blockedNames.has(base) || base.startsWith('.env')) {
      return res.status(404).end()
    }
    const index = path.join(staticRoot, 'index.html')
    if (fs.existsSync(index)) return res.sendFile(index)
    res.status(404).send('UI not built. Run npm run build:web')
  })

  app.use((err, req, res, next) => {
    log.error('Unhandled request error', { path: req.path, method: req.method, message: err.message })
    if (res.headersSent) return next(err)
    res.status(500).json({ error: 'Internal server error' })
  })

  const server = app.listen(config.port, () => {
    log.info('Orion HRMS listening', { port: config.port, env: config.nodeEnv })
  })

  function shutdown(signal) {
    log.info('Shutting down', { signal })
    server.close(async () => {
      try {
        await db.close()
      } catch (_) {}
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10000).unref()
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

main().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
