const Database = require('better-sqlite3')
const db = new Database(process.env.DB || 'hrms.db')
const email = (process.argv[2] || 'amisha@orion-led.com').toLowerCase()
const u = db.prepare('select id,name,email,role,active from users where email=?').get(email)
if (!u) {
  console.log(`NOT FOUND: ${email}`)
  const similar = db
    .prepare("select name,email from users where email like ? or lower(name) like ? limit 15")
    .all(`%amish%`, `%amish%`)
  console.log('Similar accounts:', similar.length ? similar : '(none)')
  console.log('Sample logins:')
  for (const r of db.prepare("select email,name from users where role='employee' and active=1 order by name limit 8").all()) {
    console.log(`  ${r.email}  (${r.name})`)
  }
  console.log('Admin:', db.prepare("select email from users where role='admin'").get()?.email)
} else {
  console.log('FOUND:', u)
}
