const Database = require('better-sqlite3')
const db = new Database(process.env.DB || 'hrms.db')
try {
  db.exec('alter table users add column must_change_password int default 0')
} catch (_) {}
const n = db.prepare("update users set must_change_password=1 where role='employee'").run()
console.log(`Flagged ${n.changes} employees to set their own password on next login`)
