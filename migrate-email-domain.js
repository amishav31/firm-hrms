const Database = require('better-sqlite3')
const db = new Database(process.env.DB || 'hrms.db')
const rows = db.prepare("select id, email from users where email like '%@firm.com'").all()
const upd = db.prepare('update users set email=? where id=?')
for (const r of rows) {
  const next = r.email.replace(/@firm\.com$/i, '@orion-led.com')
  try {
    upd.run(next, r.id)
    console.log(`${r.email} -> ${next}`)
  } catch (e) {
    console.log(`SKIP ${r.email}: ${e.message}`)
  }
}
console.log(`Migrated ${rows.length} accounts`)
