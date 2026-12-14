-- Orion HRMS initial schema (Postgres). Types kept close to SQLite for app compatibility.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  hash TEXT,
  role TEXT DEFAULT 'employee',
  dept TEXT,
  ctc DOUBLE PRECISION DEFAULT 0,
  active INTEGER DEFAULT 1,
  designation TEXT,
  nationality TEXT,
  gender TEXT,
  dob TEXT,
  doj TEXT,
  marital_status TEXT,
  guardian_name TEXT,
  aadhaar TEXT,
  pan TEXT,
  mobile TEXT,
  must_change_password INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS punches (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  type TEXT,
  ts TEXT,
  date TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  mode TEXT,
  photo TEXT,
  acc DOUBLE PRECISION,
  note TEXT,
  offline INTEGER DEFAULT 0,
  site TEXT
);

CREATE TABLE IF NOT EXISTS leaves (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  type TEXT,
  from_d TEXT,
  to_d TEXT,
  reason TEXT,
  status TEXT DEFAULT 'Pending'
);

CREATE TABLE IF NOT EXISTS sites (
  id SERIAL PRIMARY KEY,
  name TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  radius DOUBLE PRECISION DEFAULT 200
);

CREATE TABLE IF NOT EXISTS payroll (
  user_id INTEGER NOT NULL REFERENCES users(id),
  month TEXT NOT NULL,
  data TEXT,
  net DOUBLE PRECISION,
  status TEXT DEFAULT 'Draft',
  bonus DOUBLE PRECISION DEFAULT 0,
  other DOUBLE PRECISION DEFAULT 0,
  PRIMARY KEY (user_id, month)
);

CREATE TABLE IF NOT EXISTS holidays (
  id SERIAL PRIMARY KEY,
  date TEXT UNIQUE,
  name TEXT NOT NULL,
  optional INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_punches_user_date ON punches(user_id, date);
CREATE INDEX IF NOT EXISTS idx_punches_date ON punches(date);
CREATE INDEX IF NOT EXISTS idx_leaves_user ON leaves(user_id);
