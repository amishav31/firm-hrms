/**
 * One-shot migration: SQLite hrms.db (+ optional photos/) → Postgres (+ optional S3).
 * Non-destructive to the SQLite source. Does NOT run seed scripts.
 *
 * Usage:
 *   set DATABASE_URL=postgres://orion:orion@localhost:5432/orion_hrms
 *   node scripts/migrate-sqlite-to-postgres.js
 *
 * Optional:
 *   SQLITE_PATH=./hrms.db
 *   PHOTOS_DIR=./photos
 *   S3_BUCKET=... AWS_REGION=... AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=...
 */
const path = require('path')
const fs = require('fs')
const Database = require('better-sqlite3')
const { loadConfig } = require('../config')
const db = require('../db')
const { initStorage, uploadFileToS3, objectKey } = require('../storage')

async function main() {
  const sqlitePath = path.resolve(process.env.SQLITE_PATH || path.join(__dirname, '..', 'hrms.db'))
  if (!fs.existsSync(sqlitePath)) {
    console.error('SQLite file not found:', sqlitePath)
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
  initStorage({
    isProduction: false,
    s3Bucket: config.s3Bucket,
    awsRegion: config.awsRegion,
    awsAccessKeyId: config.awsAccessKeyId,
    awsSecretAccessKey: config.awsSecretAccessKey,
    photosDir: config.photosDir,
  })
  await db.migrate()

  const sqlite = new Database(sqlitePath, { readonly: true })
  const src = {
    users: sqlite.prepare('select count(*) as c from users').get().c,
    punches: sqlite.prepare('select count(*) as c from punches').get().c,
    leaves: sqlite.prepare('select count(*) as c from leaves').get().c,
    sites: safeCount(sqlite, 'sites'),
    payroll: safeCount(sqlite, 'payroll'),
    holidays: safeCount(sqlite, 'holidays'),
  }
  console.log('SQLite source counts:', src)

  const destUsers = await db.get('select count(*)::int as c from users')
  if (destUsers && destUsers.c > 0) {
    console.error('Destination Postgres already has users. Refusing to overwrite. Empty the DB first if intentional.')
    process.exit(1)
  }

  const users = sqlite.prepare('select * from users').all()
  for (const u of users) {
    await db.run(
      `insert into users(id,name,email,hash,role,dept,ctc,active,designation,nationality,gender,dob,doj,marital_status,guardian_name,aadhaar,pan,mobile,must_change_password)
       values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        u.id,
        u.name,
        u.email,
        u.hash,
        u.role,
        u.dept,
        u.ctc,
        u.active,
        u.designation || null,
        u.nationality || null,
        u.gender || null,
        u.dob || null,
        u.doj || null,
        u.marital_status || null,
        u.guardian_name || null,
        u.aadhaar || null,
        u.pan || null,
        u.mobile || null,
        u.must_change_password || 0,
      ],
    )
  }
  await db.run(`select setval(pg_get_serial_sequence('users','id'), coalesce((select max(id) from users),1))`)

  const punches = sqlite.prepare('select * from punches').all()
  const photosDir = path.resolve(process.env.PHOTOS_DIR || path.join(__dirname, '..', 'photos'))
  let photosUploaded = 0
  for (const p of punches) {
    let photoKey = p.photo || null
    if (photoKey && config.s3Bucket) {
      const local = path.join(photosDir, path.basename(photoKey))
      if (fs.existsSync(local)) {
        const key = objectKey(p.user_id, path.basename(photoKey))
        await uploadFileToS3(local, key)
        photoKey = key
        photosUploaded++
      }
    }
    await db.run(
      `insert into punches(id,user_id,type,ts,date,lat,lng,mode,photo,acc,note,offline,site)
       values(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        p.id,
        p.user_id,
        p.type,
        p.ts,
        p.date,
        p.lat,
        p.lng,
        p.mode,
        photoKey,
        p.acc ?? null,
        p.note ?? null,
        p.offline || 0,
        p.site ?? null,
      ],
    )
  }
  await db.run(
    `select setval(pg_get_serial_sequence('punches','id'), coalesce((select max(id) from punches),1))`,
  )

  const leaves = sqlite.prepare('select * from leaves').all()
  for (const l of leaves) {
    await db.run(
      `insert into leaves(id,user_id,type,from_d,to_d,reason,status) values(?,?,?,?,?,?,?)`,
      [l.id, l.user_id, l.type, l.from_d, l.to_d, l.reason, l.status],
    )
  }
  await db.run(`select setval(pg_get_serial_sequence('leaves','id'), coalesce((select max(id) from leaves),1))`)

  if (tableExists(sqlite, 'sites')) {
    for (const s of sqlite.prepare('select * from sites').all()) {
      await db.run('insert into sites(id,name,lat,lng,radius) values(?,?,?,?,?)', [
        s.id,
        s.name,
        s.lat,
        s.lng,
        s.radius,
      ])
    }
    await db.run(`select setval(pg_get_serial_sequence('sites','id'), coalesce((select max(id) from sites),1))`)
  }

  if (tableExists(sqlite, 'holidays')) {
    for (const h of sqlite.prepare('select * from holidays').all()) {
      await db.run('insert into holidays(id,date,name,optional) values(?,?,?,?)', [
        h.id,
        h.date,
        h.name,
        h.optional || 0,
      ])
    }
    await db.run(
      `select setval(pg_get_serial_sequence('holidays','id'), coalesce((select max(id) from holidays),1))`,
    )
  }

  if (tableExists(sqlite, 'payroll')) {
    for (const r of sqlite.prepare('select * from payroll').all()) {
      await db.run(
        'insert into payroll(user_id,month,data,net,status,bonus,other) values(?,?,?,?,?,?,?)',
        [r.user_id, r.month, r.data, r.net, r.status, r.bonus || 0, r.other || 0],
      )
    }
  }

  sqlite.close()

  const dest = {
    users: (await db.get('select count(*)::int as c from users')).c,
    punches: (await db.get('select count(*)::int as c from punches')).c,
    leaves: (await db.get('select count(*)::int as c from leaves')).c,
  }
  console.log('Postgres destination counts:', dest)
  console.log('Photos uploaded to S3:', photosUploaded)
  if (dest.users !== src.users || dest.punches !== src.punches || dest.leaves !== src.leaves) {
    console.error('COUNT MISMATCH — inspect before using this database')
    process.exit(1)
  }
  console.log('Migration OK')
  await db.close()
}

function tableExists(sqlite, name) {
  return !!sqlite.prepare("select 1 from sqlite_master where type='table' and name=?").get(name)
}
function safeCount(sqlite, name) {
  if (!tableExists(sqlite, name)) return 0
  return sqlite.prepare(`select count(*) as c from ${name}`).get().c
}

main().catch(async (e) => {
  console.error(e)
  try {
    await db.close()
  } catch (_) {}
  process.exit(1)
})
