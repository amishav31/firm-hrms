const Database = require('better-sqlite3')
const db = new Database(process.env.DB || 'hrms.db')
const rows = db
  .prepare(
    `select name, email, role, designation, dept, active
     from users
     order by case when role='admin' then 0 else 1 end, name`,
  )
  .all()
console.log(`Total accounts: ${rows.length}\n`)
for (const r of rows) {
  const status = r.active ? 'active' : 'inactive'
  const title = r.designation || r.dept || '—'
  console.log(`${status.padEnd(8)} ${r.role.padEnd(9)} ${r.email.padEnd(36)} ${r.name} · ${title}`)
}
