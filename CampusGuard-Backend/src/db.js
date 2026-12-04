const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { DEFAULT_MODS, triage, aiSummary } = require('./constants');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS colleges (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1,
  services_json TEXT DEFAULT '{"student":true,"coordinator":true,"admin":true}',
  admin_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  sid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  college_code TEXT NOT NULL,
  college_name TEXT NOT NULL,
  department TEXT NOT NULL,
  year TEXT NOT NULL,
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  emergency_contact TEXT DEFAULT '',
  photo TEXT,
  anon_default INTEGER DEFAULT 0,
  live_default INTEGER DEFAULT 0,
  pin_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mobile TEXT NOT NULL,
  sid TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  n TEXT NOT NULL,
  r TEXT NOT NULL,
  m TEXT NOT NULL,
  ph TEXT NOT NULL,
  cid TEXT NOT NULL UNIQUE,
  pwh TEXT NOT NULL,
  sos INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wings (
  key_name TEXT PRIMARY KEY,
  n TEXT NOT NULL,
  s TEXT NOT NULL,
  ic TEXT NOT NULL,
  c TEXT NOT NULL,
  route_to TEXT NOT NULL,
  types_json TEXT NOT NULL,
  act TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routing_rules (
  rule_key TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  mod TEXT NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  loc TEXT NOT NULL,
  status TEXT NOT NULL,
  time INTEGER NOT NULL,
  anon INTEGER DEFAULT 0,
  by_name TEXT NOT NULL,
  sid TEXT NOT NULL,
  mobile TEXT NOT NULL,
  photo TEXT,
  assigned_to TEXT,
  man INTEGER DEFAULT 0,
  escalated INTEGER DEFAULT 0,
  p TEXT NOT NULL,
  tag TEXT NOT NULL,
  lang TEXT NOT NULL,
  rate INTEGER,
  log_json TEXT DEFAULT '[]',
  chat_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id TEXT PRIMARY KEY,
  time INTEGER NOT NULL,
  upd INTEGER NOT NULL,
  name TEXT NOT NULL,
  sid TEXT NOT NULL,
  mobile TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  to_json TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trusted_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_sid TEXT NOT NULL,
  name TEXT NOT NULL,
  ph TEXT NOT NULL,
  rel TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  time INTEGER NOT NULL,
  unread INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  time INTEGER NOT NULL,
  dismissed INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dispatch_notes (
  idx INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL,
  to_staff TEXT NOT NULL,
  time INTEGER NOT NULL,
  txt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS counselling_bookings (
  student_sid TEXT PRIMARY KEY,
  slot TEXT NOT NULL,
  time INTEGER NOT NULL
);
`);

function pickLeastBusyCoordinator(modKey) {
  const team = db.prepare('SELECT * FROM staff WHERE m = ?').all(modKey);
  if (!team.length) return 'none';
  const openRows = db.prepare("SELECT assigned_to, COUNT(*) as c FROM reports WHERE status != 'Resolved' GROUP BY assigned_to").all();
  const totalRows = db.prepare('SELECT assigned_to, COUNT(*) as c FROM reports GROUP BY assigned_to').all();
  const openMap = Object.fromEntries(openRows.map((x) => [x.assigned_to, x.c]));
  const totalMap = Object.fromEntries(totalRows.map((x) => [x.assigned_to, x.c]));
  team.sort((a, b) => (openMap[a.id] || 0) - (openMap[b.id] || 0) || (totalMap[a.id] || 0) - (totalMap[b.id] || 0));
  return team[0].id;
}

function autoAssignUnassigned(createNotes = true) {
  const unassigned = db.prepare("SELECT * FROM reports WHERE assigned_to IS NULL OR assigned_to = ''").all();
  const rulesRows = db.prepare('SELECT * FROM routing_rules').all();
  const rules = Object.fromEntries(rulesRows.map((r) => [r.rule_key, r.staff_id]));
  const updateStmt = db.prepare('UPDATE reports SET assigned_to = ? WHERE id = ?');
  const noteStmt = db.prepare('INSERT INTO dispatch_notes (id, to_staff, time, txt) VALUES (?, ?, ?, ?)');

  for (const r of unassigned) {
    const target = rules[`${r.mod}|${r.type}`] || pickLeastBusyCoordinator(r.mod);
    updateStmt.run(target, r.id);
    if (createNotes && target !== 'none') {
      noteStmt.run(r.id, target, Date.now(), `${aiSummary(r)} · Priority: ${r.p}`);
    }
  }
}

function seedIfEmpty() {
  const collegeCount = db.prepare('SELECT COUNT(*) as c FROM colleges').get().c;
  if (collegeCount > 0) return;

  const now = Date.now();
  db.prepare('INSERT INTO colleges (code, name, admin_hash) VALUES (?, ?, ?)').run(
    config.collegeCode,
    config.collegeName,
    '85f2124bf94e9df27e016bb78dd70343d4e55b28ab879cecc62ad37c65fa28d3'
  );

  const insertWing = db.prepare(
    'INSERT INTO wings (key_name, n, s, ic, c, route_to, types_json, act) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const w of Object.values(DEFAULT_MODS)) {
    insertWing.run(w.key, w.n, w.s, w.ic, w.c, w.to, JSON.stringify(w.types), w.act);
  }

  const students = [
    ['VITS-2201', 'Sravan Kumar', '9063405925', 'Computer Science and Engineering', '3rd Year', 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65'],
    ['VITS-2204', 'Ananya Reddy', '9849011223', 'Computer Science and Engineering', '2nd Year', '172afe9eb2c56af88ef95bcbd3dbf70f28da9e2fe2cedc41b8a7c72b4da3b99b'],
    ['VITS-2219', 'Karthik Varma', '9849022334', 'Computer Science and Engineering', '4th Year', '7f3b53312fcd46b80644cc9be5eed65101a23af81b2553ddb29e8d024b72a1a8'],
  ];
  const insertStudent = db.prepare(
    'INSERT INTO students (sid, name, mobile, college_code, college_name, department, year, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const s of students) {
    insertStudent.run(s[0], s[1], s[2], config.collegeCode, config.collegeName, s[3], s[4], s[5], now);
  }

  db.prepare('INSERT INTO trusted_contacts (student_sid, name, ph, rel) VALUES (?, ?, ?, ?)').run(
    'VITS-2201',
    'Parent (Home)',
    '9063405925',
    'Parent'
  );

  const staffList = [
    ['H1', 'Capt. Rao', 'Chief Security Officer', 'green', '9848011111', 'SEC01', '9234ebf40bfed92c58c2c2f8a8f352cd20d787fa0930ce4a8354adca9128e09c', 1],
    ['H2', 'Mr. Suresh Babu', 'Security Supervisor', 'green', '9848022222', 'SEC02', '345037e2630f83cb9fa3b6f11547b9ded1b5ed309e780298cf10ffeb18241810', 1],
    ['P1', 'Miss Priya Devi', 'Green & Facilities Coordinator', 'green', '9848012345', 'SEC03', 'adbb594f37dbc7968976afd997a8426a338f82d1b5727376946de0ee5a8f6c45', 0],
    ['D1', 'Dr. Prasad Reddy', 'Campus Head', 'drug', '9848044444', 'CHD01', '73aa7216e790db9a3d2a001259b24da305eb5859c576c80644228a94797c97d1', 0],
    ['D2', 'Mr. Venkat Rao', 'Chief Proctor', 'drug', '9848055555', 'CHD02', 'a59a7fc4716f569103438e87c07b8bd2ddf7b1b664e6910c1d8ecafa0feab223', 0],
    ['W1', 'Prof. Meera Devi', 'Women’s Cell Head', 'women', '9848066666', 'WOM01', '9f46323b789d526d71c5f58eadd83761e87c5858eb450c72df32091c2eb77dd9', 0],
    ['W2', 'Dr. Lakshmi Nair', 'Women’s Cell Counsel', 'women', '9848077777', 'WOM02', '619892b2080311278ada6815852923ceceee0b09c7116e7a4c8b3700e46a452e', 0],
    ['C1', 'Dr. Anil Sharma', 'Counsellor', 'well', '9848088888', 'WEL01', 'cb31d696f0df4eee42676a28eacfdd6643974b6d546f9fdb2d57f1727c03af52', 0],
    ['C2', 'Ms. Sneha Iyer', 'Student Counsellor', 'well', '9848099999', 'WEL02', '1d47f3acf95a02308cc67eb3e426a0847989ba53825bbfd5d2fe82a70bbecfcd', 0],
    ['M1', 'Nurse Kavita', 'Campus Nurse', 'medical', '9848010101', 'MED01', 'b9dec99402386f16005c7301587d75b2b18a310cbdf3751e6daac06bf96676c6', 0],
    ['M2', 'Dr. Rahul Verma', 'Campus Doctor', 'medical', '9848020202', 'MED02', '1ea1718528d9dcb9236bdab32aef0c61b34a2510d1609b40493329d26f23be94', 0],
  ];
  const insertStaff = db.prepare('INSERT INTO staff (id, n, r, m, ph, cid, pwh, sos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const st of staffList) insertStaff.run(...st);

  db.prepare('INSERT INTO routing_rules (rule_key, staff_id) VALUES (?, ?)').run('women|Unsafe area', 'H2');

  const RES_NOTES = {
    'Water leakage': 'Plumber fixed the leaking valve and verified water pressure. Thank you for reporting.',
    'Electricity overuse': 'Switched off unused lab/hall appliances and notified floor attendant.',
    'Garbage & waste': 'Housekeeping cleared the bins and sanitized the area.',
    'Fainting or unconscious': 'Campus nurse attended promptly; student rested and recovered safely.',
  };

  const D = [
    ['green', 'Water leakage', 'Tap running continuously in 2nd floor washroom', 'Block C', 'Resolved', 1, 0, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['green', 'Garbage & waste', 'Overflowing waste bins behind main canteen', 'Canteen', 'In review', 2, 0, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['green', 'Electricity overuse', 'Lights and fans left on in empty computer lab', 'Block C', 'Resolved', 3, 0, 'Ananya Reddy', 'VITS-2204', '9849011223'],
    ['drug', 'Alcohol on campus', 'Group spotted near ground boundary after 9 pm', 'Ground', 'Received', 0.5, 1, 'Anonymous', 'Hidden', '9849022334'],
    ['women', 'Harassment', 'Verbal harassment reported near main entrance road', 'Main gate', 'In review', 1.5, 0, 'Karthik Varma', 'VITS-2219', '9849033445'],
    ['well', 'Bullying or ragging', 'First-year students pressured by seniors in corridor', 'Hostel A', 'Received', 0.8, 1, 'Anonymous', 'Hidden', '9849044556'],
    ['green', 'Garbage & waste', 'Plastic litter accumulated outside reading hall', 'Library', 'Resolved', 4, 0, 'Student Reporter', 'VITS-2231', '9849055667'],
    ['green', 'Water leakage', 'Pipe joint leaking in Hostel B ground corridor', 'Hostel B', 'In review', 2.2, 0, 'Student Reporter', 'VITS-2245', '9849066778'],
    ['drug', 'Substance use', 'Smoke smell reported in Hostel B stairwell', 'Hostel B', 'Received', 1.1, 1, 'Anonymous', 'Hidden', '9849077889'],
    ['women', 'Abusive calls or messages', 'Repeated unknown harassing calls to student', 'Hostel A', 'In review', 2.5, 0, 'Student Reporter', 'VITS-2252', '9849088990'],
    ['green', 'Electricity overuse', 'Air conditioners running in vacant seminar hall', 'Block C', 'Resolved', 5, 0, 'Student Reporter', 'VITS-2260', '9849099001'],
    ['green', 'Water leakage', 'Overhead water tank overflowing on terrace', 'Hostel B', 'Received', 0.4, 0, 'Student Reporter', 'VITS-2274', '9849010203'],
    ['women', 'Unsafe area', 'Street light not working on pathway toward ground', 'Ground', 'Received', 0.6, 0, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['medical', 'Fainting or unconscious', 'Student felt dizzy and fainted in reading hall', 'Library', 'Resolved', 3.2, 0, 'Student Reporter', 'VITS-2288', '9849020304'],
    ['medical', 'Injury or accident', 'Minor ankle sprain during evening sports practice', 'Ground', 'In review', 0.3, 0, 'Student Reporter', 'VITS-2291', '9849030405'],
    ['drug', 'Selling or supply', 'Suspicious outsider near canteen side gate', 'Canteen', 'Received', 0.2, 1, 'Anonymous', 'Hidden', '9849040506'],
  ];

  const insertRep = db.prepare(
    `INSERT INTO reports (id, mod, type, text, loc, status, time, anon, by_name, sid, mobile, photo, assigned_to, man, escalated, p, tag, lang, log_json, chat_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, ?, ?, ?, ?, ?, '[]')`
  );

  D.forEach((d, i) => {
    const id = `R${1001 + i}`;
    const t = triage(d[0], d[1], d[2]);
    const time = now - Math.round(d[5] * 864e5);
    const escalated = i === 3 || i === 5 ? 1 : 0;
    const log =
      d[4] === 'Resolved'
        ? JSON.stringify([{ by: 'P1', t: RES_NOTES[d[1]] || 'Issue inspected on site and resolved.', time: time + 36e5, st: 'Resolved' }])
        : '[]';
    insertRep.run(id, d[0], d[1], d[2], d[3], d[4], time, d[6], d[7], d[8], d[9], escalated, t.p, t.tag, t.lang, log);
  });

  autoAssignUnassigned(true);

  const notifs = [
    ['N1', 'Safety Update', 'Ground Pathway Lighting Inspection', 'Maintenance & Security team scheduled street light replacement near North Campus Ground tonight at 7:00 PM.', now - 18e5, 1],
    ['N2', 'College Announcement', 'Vignan Institute of Technology and Science — Safety Drive', 'All students are encouraged to save emergency contacts in Safe Walk and report water/power leaks promptly.', now - 72e5, 1],
    ['N3', 'Administration Message', '24/7 Subhadra Shakti & Medical Desk Active', 'Direct coordinator call & WhatsApp routing is active across Main Campus, North Campus, and Hostel Zone.', now - 216e5, 0],
    ['N4', 'Report Update', 'Report R1001 Resolved', 'Water leakage at Block C 2nd floor washroom has been fixed by facilities team.', now - 432e5, 0],
  ];
  const insertNotif = db.prepare('INSERT INTO notifications (id, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?)');
  for (const n of notifs) insertNotif.run(...n);

  db.prepare('INSERT INTO announcements (text, time, dismissed) VALUES (?, ?, 0)').run(
    'Welcome to CampusGuard at Vignan Institute of Technology and Science. Report any campus, safety, or medical concern in 30 seconds.',
    now - 36e5
  );
}

function ensureMultiCollegeMigration() {
  const cols = db.prepare("PRAGMA table_info(colleges)").all().map((c) => c.name);
  if (!cols.includes('city')) db.exec("ALTER TABLE colleges ADD COLUMN city TEXT DEFAULT ''");
  if (!cols.includes('enabled')) db.exec('ALTER TABLE colleges ADD COLUMN enabled INTEGER DEFAULT 1');
  if (!cols.includes('services_json')) {
    db.exec('ALTER TABLE colleges ADD COLUMN services_json TEXT DEFAULT \'{"student":true,"coordinator":true,"admin":true}\'');
  }

  const { sha256 } = require('./constants');
  const partnerColleges = [
    ['CAMPUS01', 'Vignan Institute of Technology and Science', 'Hyderabad, Telangana', 1, { student: true, coordinator: true, admin: true }, '85f2124bf94e9df27e016bb78dd70343d4e55b28ab879cecc62ad37c65fa28d3'],
    ['CAMPUS02', "Vignan's Foundation for Science, Technology & Research", 'Guntur, Andhra Pradesh', 1, { student: true, coordinator: true, admin: true }, sha256('a|CAMPUS02|admin123')],
    ['CAMPUS03', 'JNTU Hyderabad College of Engineering', 'Kukatpally, Hyderabad', 1, { student: true, coordinator: true, admin: true }, sha256('a|CAMPUS03|admin123')],
    ['CAMPUS04', 'Osmania University College of Engineering', 'Hyderabad, Telangana', 1, { student: true, coordinator: true, admin: true }, sha256('a|CAMPUS04|admin123')],
    ['CAMPUS05', 'CBIT — Chaitanya Bharathi Institute of Technology', 'Gandipet, Hyderabad', 1, { student: true, coordinator: true, admin: true }, sha256('a|CAMPUS05|admin123')],
    ['CAMPUS06', 'NIT Warangal (Onboarding Preview)', 'Warangal, Telangana', 0, { student: false, coordinator: false, admin: false }, sha256('a|CAMPUS06|admin123')],
  ];
  const upsertCollege = db.prepare(
    `INSERT INTO colleges (code, name, city, enabled, services_json, admin_hash)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET city = excluded.city, enabled = excluded.enabled, services_json = excluded.services_json`
  );
  for (const c of partnerColleges) {
    upsertCollege.run(c[0], c[1], c[2], c[3], JSON.stringify(c[4]), c[5]);
  }

  const extraStudents = [
    ['VFSTR-2201', 'Sravan Kumar', '9063405925', 'CAMPUS02', "Vignan's Foundation for Science, Technology & Research", 'Computer Science and Engineering', '3rd Year'],
    ['JNTUH-2201', 'Sravan Kumar', '9063405925', 'CAMPUS03', 'JNTU Hyderabad College of Engineering', 'Computer Science and Engineering', '3rd Year'],
    ['OUCE-2201', 'Sravan Kumar', '9063405925', 'CAMPUS04', 'Osmania University College of Engineering', 'Computer Science and Engineering', '3rd Year'],
    ['CBIT-2201', 'Sravan Kumar', '9063405925', 'CAMPUS05', 'CBIT — Chaitanya Bharathi Institute of Technology', 'Computer Science and Engineering', '3rd Year'],
  ];
  const insertExtraStu = db.prepare(
    `INSERT OR IGNORE INTO students (sid, name, mobile, college_code, college_name, department, year, pin_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of extraStudents) {
    insertExtraStu.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], sha256(`s|${s[2]}|1234`), Date.now());
  }
}

seedIfEmpty();
ensureMultiCollegeMigration();

module.exports = { db, pickLeastBusyCoordinator, autoAssignUnassigned };
