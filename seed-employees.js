/**
 * Seed Orion HRMS employees from staff roster + create login for each.
 * Usage: node seed-employees.js
 * Default password for all staff: Staff@12345
 */
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')
const path = require('path')

const DB = process.env.DB || path.join(__dirname, 'hrms.db')
const DEFAULT_PW = process.env.STAFF_PASSWORD || 'Staff@12345'
const db = new Database(DB)

db.exec(`create table if not exists users(
  id integer primary key,name text,email text unique,hash text,
  role text default 'employee',dept text,ctc real default 0,active int default 1
)`)

const cols = [
  ['designation', 'text'],
  ['nationality', 'text'],
  ['gender', 'text'],
  ['dob', 'text'],
  ['doj', 'text'],
  ['marital_status', 'text'],
  ['guardian_name', 'text'],
  ['aadhaar', 'text'],
  ['pan', 'text'],
  ['mobile', 'text'],
  ['must_change_password', 'int default 0'],
]
for (const [c, t] of cols) {
  try {
    db.exec(`alter table users add column ${c} ${t}`)
  } catch (_) {}
}

function parseDate(v) {
  if (v == null || v === '' || String(v).toUpperCase() === 'NA') return null
  const s = String(v).trim().replace(/\s+/g, '')
  // DD.MM.YYYY or DD-MM-YYYY or DD/MM/YYYY ; also YY like 15.05.88
  let m = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/)
  if (!m) return null
  let [, d, mo, y] = m
  if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`
  return `${y.padStart(4, '0')}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
}

function clean(v) {
  if (v == null) return ''
  const s = String(v).trim()
  if (!s || s.toUpperCase() === 'NA') return ''
  return s
}

function digits(v) {
  return clean(v).replace(/\D/g, '')
}

function emailFromName(name, used) {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  let base =
    parts.length >= 2
      ? `${parts[0]}.${parts[parts.length - 1]}`
      : parts[0] || 'staff'
  base = base.slice(0, 40)
  let email = `${base}@orion-led.com`
  let i = 2
  while (used.has(email)) {
    email = `${base}${i}@orion-led.com`
    i++
  }
  used.add(email)
  return email
}

/** Roster from company spreadsheet (image). Missing cells → empty. */
const roster = [
  { name: 'Bharat Singh Kaithura', designation: 'GM-Admin', nationality: 'Indian', gender: 'Male', dob: null, doj: '16.05.2016', marital: 'Married', guardian: null, aadhaar: null, pan: null, mobile: '8588882806' },
  { name: 'Vijay Sharma', designation: 'Chief Engineer', nationality: 'Indian', gender: 'Male', dob: null, doj: '01.07.2017', marital: 'Married', guardian: null, aadhaar: null, pan: null, mobile: '8588882839' },
  { name: 'Rabindra', designation: 'Sr. Technician', nationality: 'Indian', gender: 'Male', dob: '23.07.1975', doj: '01.04.2023', marital: 'Married', guardian: 'SHREE BHAGWAN SINGH', aadhaar: '347371439534', pan: 'ATYPK3150C', mobile: '8802888001' },
  { name: 'Manoj Kumar', designation: 'Sr. Technician', nationality: 'Indian', gender: 'Male', dob: '21.07.1977', doj: '01.04.2023', marital: 'Married', guardian: 'MOOL CHAND SHARMA', aadhaar: '732433033763', pan: 'ERIPK3502C', mobile: '9999982826' },
  { name: 'Ramkumar', designation: 'Driver', nationality: 'Indian', gender: 'Male', dob: null, doj: '03.12.2021', marital: 'Married', guardian: 'RAMSWOOP SHARMA', aadhaar: '385217833249', pan: 'BNXPS0654F', mobile: null },
  { name: 'Shivam', designation: 'Operator', nationality: 'Indian', gender: 'Male', dob: null, doj: '18.08.2021', marital: 'Unmarried', guardian: 'SHYAMVEER', aadhaar: '882101895111', pan: 'STRPS0087J', mobile: null },
  { name: 'Md Firdosh', designation: 'Driver', nationality: 'Indian', gender: 'Male', dob: null, doj: '02.05.2022', marital: 'Married', guardian: null, aadhaar: '891325495893', pan: null, mobile: null },
  { name: 'Madhur Rajdev', designation: 'VP & CTO', nationality: 'Indian', gender: 'Male', dob: '07.12.1992', doj: '01.04.2023', marital: 'Unmarried', guardian: null, aadhaar: '543514525231', pan: 'AFRPJ575E', mobile: null },
  { name: 'Anand Sharma', designation: 'Account Manager', nationality: 'Indian', gender: 'Male', dob: '13.11.1972', doj: '27.03.2024', marital: 'Married', guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Mohit Gupta', designation: 'Service Engineer', nationality: 'Indian', gender: 'Male', dob: '02-11-2005', doj: '27.04.2024', marital: 'Unmarried', guardian: 'Raj kishor prasad', aadhaar: null, pan: 'BKZPG5511A', mobile: '6207001011' },
  { name: 'Din Bandhu', designation: null, nationality: 'Indian', gender: 'Male', dob: null, doj: null, marital: null, guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Vicky', designation: null, nationality: 'Indian', gender: 'Male', dob: null, doj: null, marital: null, guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Prince Kumar', designation: 'Operator', nationality: 'Indian', gender: 'Male', dob: '05.01.2005', doj: '22.12.2023', marital: 'Married', guardian: 'Ram Kumar', aadhaar: '945755555555', pan: 'BMCPK2335F', mobile: '8851747571' },
  { name: 'Raj Kumar', designation: null, nationality: 'Indian', gender: 'Male', dob: null, doj: null, marital: null, guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Sujal Kumar', designation: 'Operator', nationality: 'Indian', gender: 'Male', dob: '02.02.2005', doj: '30.07.2023', marital: 'Unmarried', guardian: 'JITENDER PRASAD', aadhaar: null, pan: null, mobile: null },
  { name: 'Pinkesh', designation: 'Operator', nationality: 'Indian', gender: 'Male', dob: '05.01.2001', doj: '14.05.2024', marital: 'Married', guardian: 'MAHESH SHARMA', aadhaar: '589105580101', pan: null, mobile: null },
  { name: 'Anil Kumar', designation: null, nationality: 'Indian', gender: 'Male', dob: null, doj: null, marital: null, guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Kashmir Singh', designation: 'Housekeeper', nationality: 'Indian', gender: 'Male', dob: '20.07.1984', doj: '22.05.2023', marital: 'Married', guardian: 'Shree Ram', aadhaar: '955932373153', pan: 'KZAPS2222F', mobile: null },
  { name: 'Nikita Santosh Gamre', designation: 'Receptionist', nationality: 'Indian', gender: 'Female', dob: '27.08.1998', doj: '17.03.2023', marital: 'Unmarried', guardian: 'vinayak gangaram sawant', aadhaar: '852718791212', pan: 'BPRPG4799M', mobile: null },
  { name: 'Manoj Kumar Bhuyan', designation: 'Trainee Technician', nationality: 'Indian', gender: 'Male', dob: '15.05.1989', doj: '11.08.2023', marital: 'Married', guardian: 'kandula bhuyan', aadhaar: '254254855207', pan: 'AMAFB6459Q', mobile: null },
  { name: 'Manesh', designation: null, nationality: 'Indian', gender: 'Male', dob: '15.05.88', doj: '11.08.2023', marital: 'Married', guardian: 'NAROJI TAYAGI GATKARI', aadhaar: '290815111204', pan: 'BPEPG2450R', mobile: null },
  { name: 'Mohd Ayub', designation: 'Electrician', nationality: 'Indian', gender: 'Male', dob: '05.05.1994', doj: '07.10.2023', marital: 'Unmarried', guardian: 'MD. IBRAHIM KHAN', aadhaar: '945428272235', pan: 'OBNPK0212A', mobile: null },
  { name: 'Sanjay', designation: 'Peon', nationality: 'Indian', gender: 'Male', dob: '10.05.1973', doj: '01.10.2023', marital: 'Married', guardian: null, aadhaar: '754593741342', pan: 'ALMPP2722H', mobile: null },
  { name: 'Chandan Tiwari', designation: 'Sr. LED Engineer', nationality: 'Indian', gender: 'Male', dob: '15.12.1994', doj: '01.02.2024', marital: 'Married', guardian: 'BINAY KUMAR TIWARY', aadhaar: '311215016754', pan: 'BAUFT1181E', mobile: null },
  { name: 'Nishtha Mishra', designation: 'Receptionist', nationality: 'Indian', gender: 'Female', dob: '01.09.1998', doj: '20.01.2024', marital: 'Unmarried', guardian: 'SHASHIKANT MISHRA', aadhaar: '728833433623', pan: 'EXHPM1114A', mobile: null },
  { name: 'Aniket', designation: 'Peon/asola', nationality: 'Indian', gender: 'Male', dob: '21.12.2007', doj: '01.04.2024', marital: 'Unmarried', guardian: 'SATYAN SINGH', aadhaar: null, pan: null, mobile: null },
  { name: 'Rohit Saini', designation: null, nationality: 'Indian', gender: 'Male', dob: '03.09.1997', doj: null, marital: 'Married', guardian: 'Suresh Pal', aadhaar: null, pan: null, mobile: null },
  { name: 'Nitin Kumar', designation: 'ASM', nationality: 'Indian', gender: 'Male', dob: '07-03-1991', doj: '02.12.2023', marital: 'Married', guardian: null, aadhaar: null, pan: null, mobile: null },
  { name: 'Prachi Sharma', designation: 'Sales & marketing', nationality: 'Indian', gender: 'Female', dob: '14-02-1999', doj: '14.04.2024', marital: 'Unmarried', guardian: 'Mr. Mahesh Kumar Sharma', aadhaar: null, pan: null, mobile: '9958933212' },
  { name: 'Shreya Pandey', designation: 'HR & Marketing', nationality: 'Indian', gender: 'Female', dob: '01.05.2001', doj: '07.03.2024', marital: 'Unmarried', guardian: 'Mr. Manoj Pandey', aadhaar: null, pan: null, mobile: '837391500' },
  { name: 'Mukund Puranik', designation: 'RSM', nationality: 'Indian', gender: 'Male', dob: null, doj: '15.05.2023', marital: 'Married', guardian: 'DATTARAYA GANGADHAR', aadhaar: null, pan: null, mobile: null },
  { name: 'Ashwani Yadav', designation: 'BSM', nationality: 'Indian', gender: 'Male', dob: null, doj: '01.09.2023', marital: 'Married', guardian: 'DATTARAYA GANGADHAR', aadhaar: null, pan: null, mobile: null },
  { name: 'Amisha', designation: 'Trainee Engineer', nationality: 'Indian', gender: 'Female', dob: '20.11.2004', doj: '05.03.2024', marital: 'Unmarried', guardian: 'DEVI DAYAL', aadhaar: '473723372482', pan: 'EVMPA7337L', mobile: '9648755571' },
  { name: 'Anshika Trivedi', designation: 'Trainee Engineer', nationality: 'Indian', gender: 'Female', dob: '08.01.2002', doj: '05.03.2024', marital: 'Unmarried', guardian: 'Dharmendra Kumar', aadhaar: '313031337352', pan: 'CTAPT2422C', mobile: '954875511' },
]

const hash = bcrypt.hashSync(DEFAULT_PW, 10)
const usedEmails = new Set(
  db.prepare('select email from users').all().map((r) => r.email.toLowerCase()),
)

const insert = db.prepare(`
  insert into users(
    name,email,hash,role,dept,designation,nationality,gender,dob,doj,
    marital_status,guardian_name,aadhaar,pan,mobile,ctc,active,must_change_password
  ) values (?,?,?,?,?,?,?,?,?,?,?,?, '','', ?,0,1,1)
`)

// Profile update only — do NOT reset password; never store Aadhaar/PAN
const update = db.prepare(`
  update users set
    name=?, role='employee', dept=?, designation=?, nationality=?, gender=?,
    dob=?, doj=?, marital_status=?, guardian_name=?, aadhaar='', pan='', mobile=?, active=1
  where email=?
`)
// Wipe any previously stored identity numbers
try {
  db.prepare("update users set aadhaar='', pan=''").run()
} catch (_) {}

const find = db.prepare('select id,email from users where email=?')

const logins = []
const tx = db.transaction(() => {
  for (const e of roster) {
    const byName = db
      .prepare("select id,email from users where lower(name)=lower(?) and role='employee'")
      .get(e.name)
    const designation = clean(e.designation)
    const email = byName ? byName.email : emailFromName(e.name, usedEmails)
    const row = {
      name: e.name.trim(),
      email,
      designation,
      dept: designation,
      nationality: clean(e.nationality) || 'Indian',
      gender: clean(e.gender),
      dob: parseDate(e.dob),
      doj: parseDate(e.doj),
      marital: clean(e.marital),
      guardian: clean(e.guardian),
      mobile: digits(e.mobile),
    }

    if (find.get(row.email)) {
      update.run(
        row.name,
        row.dept,
        row.designation,
        row.nationality,
        row.gender,
        row.dob,
        row.doj,
        row.marital,
        row.guardian,
        row.mobile,
        row.email,
      )
      logins.push({
        name: row.name,
        email: row.email,
        password: '(unchanged — employee may have set their own)',
        action: 'updated',
      })
    } else {
      insert.run(
        row.name,
        row.email,
        hash,
        'employee',
        row.dept,
        row.designation,
        row.nationality,
        row.gender,
        row.dob,
        row.doj,
        row.marital,
        row.guardian,
        row.mobile,
      )
      logins.push({ name: row.name, email: row.email, password: DEFAULT_PW, action: 'created' })
    }
  }
})

tx()

console.log(`Seeded ${logins.length} employees into ${DB}`)
console.log(`Default password for all: ${DEFAULT_PW}`)
console.log('--- Logins ---')
for (const l of logins) {
  console.log(`${l.action.padEnd(8)} ${l.email.padEnd(36)} ${l.name}`)
}

const fs = require('fs')
const out = path.join(__dirname, 'employee-logins.txt')
fs.writeFileSync(
  out,
  [
    'Orion HRMS employee logins',
    `Password for all: ${DEFAULT_PW}`,
    '',
    ...logins.map((l) => `${l.email}\t${l.password}\t${l.name}`),
    '',
  ].join('\n'),
)
console.log(`Wrote ${out}`)
