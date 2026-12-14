/** Read-only: find which accounts still accept the known seed password. */
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')
const d = new Database('hrms.db', { readonly: true })
const pw = 'Staff@12345'
const admins = d.prepare(`select email, must_change_password from users where role='admin' and active=1`).all()
for (const a of admins) {
  const row = d.prepare('select hash from users where email=?').get(a.email)
  console.log('admin', a.email, 'staffDefault=', bcrypt.compareSync(pw, row.hash), 'mustChange=', !!a.must_change_password)
}
const emps = d
  .prepare(`select email, must_change_password from users where role='employee' and active=1`)
  .all()
let hits = 0
for (const u of emps) {
  const row = d.prepare('select hash from users where email=?').get(u.email)
  if (bcrypt.compareSync(pw, row.hash)) {
    hits++
    console.log('employee_ok', u.email, 'mustChange=', !!u.must_change_password)
    if (hits >= 3) break
  }
}
console.log('employee_hits_sample_capped=', hits)
d.close()
