const Database = require('better-sqlite3')
const db = new Database(process.env.DB || 'hrms.db')

const oldEmail = 'anitha@orion-led.com'
const newEmail = 'amisha@orion-led.com'
const u = db.prepare('select * from users where email=? or lower(name)=?').get(oldEmail, 'anitha')
if (!u) {
  console.log('No Anitha account found')
  process.exit(1)
}
const clash = db.prepare('select id from users where email=?').get(newEmail)
if (clash && clash.id !== u.id) {
  console.log(`Email ${newEmail} already taken by id=${clash.id}`)
  process.exit(1)
}
db.prepare('update users set name=?, email=? where id=?').run('Amisha', newEmail, u.id)
console.log(`Updated id=${u.id}: ${u.name} <${u.email}> -> Amisha <${newEmail}>`)
