const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { DEFAULT_MODS, triage, aiSummary, sha256 } = require('./constants');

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
  spam_strikes INTEGER DEFAULT 0,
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
  college_code TEXT NOT NULL DEFAULT 'GFIT',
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
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  staff_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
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
  assigned_ids_json TEXT DEFAULT '[]',
  man INTEGER DEFAULT 0,
  is_spam INTEGER DEFAULT 0,
  spam_reason TEXT,
  escalated INTEGER DEFAULT 0,
  p TEXT NOT NULL,
  tag TEXT NOT NULL,
  lang TEXT NOT NULL,
  rate INTEGER,
  media_meta_json TEXT,
  cluster_count INTEGER DEFAULT 1,
  ai_verify_json TEXT,
  broadcast_status TEXT DEFAULT 'NONE',
  log_json TEXT DEFAULT '[]',
  chat_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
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
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  time INTEGER NOT NULL,
  unread INTEGER DEFAULT 1,
  target_role TEXT DEFAULT 'all',
  target_id TEXT
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  text TEXT NOT NULL,
  time INTEGER NOT NULL,
  dismissed INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dispatch_notes (
  idx INTEGER PRIMARY KEY AUTOINCREMENT,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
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

CREATE TABLE IF NOT EXISTS ride_pools (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  student_sid TEXT NOT NULL,
  driver_name TEXT NOT NULL,
  driver_mobile TEXT NOT NULL,
  mode TEXT NOT NULL,
  from_loc TEXT NOT NULL,
  to_loc TEXT NOT NULL,
  departure_time TEXT NOT NULL,
  seats_total INTEGER NOT NULL,
  seats_left INTEGER NOT NULL,
  vehicle_info TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  status TEXT DEFAULT 'Open',
  passengers_json TEXT DEFAULT '[]',
  spam_reports INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS question_papers (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  title TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  department TEXT NOT NULL,
  semester TEXT NOT NULL,
  exam_year TEXT NOT NULL,
  exam_type TEXT NOT NULL,
  doc_type TEXT DEFAULT 'PQP',
  file_name TEXT DEFAULT '',
  mime_type TEXT DEFAULT 'application/pdf',
  file_size INTEGER DEFAULT 0,
  file_url TEXT,
  file_data TEXT,
  uploaded_by TEXT NOT NULL,
  uploader_sid TEXT NOT NULL,
  summary_topics TEXT DEFAULT '',
  questions_json TEXT DEFAULT '[]',
  downloads INTEGER DEFAULT 0,
  spam_reports INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS emergency_broadcasts (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL DEFAULT 'GFIT',
  report_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  loc TEXT NOT NULL,
  campus TEXT NOT NULL,
  wing TEXT NOT NULL,
  severity TEXT NOT NULL,
  report_count INTEGER DEFAULT 1,
  ai_verified INTEGER DEFAULT 0,
  ai_confidence INTEGER DEFAULT 0,
  ai_reason TEXT DEFAULT '',
  verified_by TEXT NOT NULL,
  media_url TEXT,
  status TEXT DEFAULT 'ACTIVE',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_delegations (
  college_code TEXT PRIMARY KEY,
  active INTEGER DEFAULT 0,
  staff_id TEXT DEFAULT '',
  staff_name TEXT DEFAULT '',
  allowed_features TEXT DEFAULT '["overview","campus","reports","history","ops","smartlib"]',
  expires_at INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT 0
);
`);

function ensureCollegeCodeColumns() {
  const addCol = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  };
  addCol('colleges', 'city', "TEXT DEFAULT ''");
  addCol('colleges', 'enabled', 'INTEGER DEFAULT 1');
  addCol('colleges', 'services_json', `'{"student":true,"coordinator":true,"admin":true}'`);
  addCol('students', 'spam_strikes', 'INTEGER DEFAULT 0');
  addCol('staff', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('routing_rules', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('reports', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('reports', 'assigned_ids_json', "TEXT DEFAULT '[]'");
  addCol('reports', 'is_spam', 'INTEGER DEFAULT 0');
  addCol('reports', 'spam_reason', 'TEXT');
  addCol('reports', 'media_meta_json', 'TEXT');
  addCol('reports', 'cluster_count', 'INTEGER DEFAULT 1');
  addCol('reports', 'ai_verify_json', 'TEXT');
  addCol('reports', 'broadcast_status', "TEXT DEFAULT 'NONE'");
  addCol('sos_alerts', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('notifications', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('notifications', 'target_role', "TEXT DEFAULT 'all'");
  addCol('notifications', 'target_id', 'TEXT');
  addCol('announcements', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('dispatch_notes', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('ride_pools', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('ride_pools', 'spam_reports', 'INTEGER DEFAULT 0');
  addCol('question_papers', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('question_papers', 'spam_reports', 'INTEGER DEFAULT 0');
  addCol('question_papers', 'doc_type', "TEXT DEFAULT 'PQP'");
  addCol('question_papers', 'file_name', "TEXT DEFAULT ''");
  addCol('question_papers', 'mime_type', "TEXT DEFAULT 'application/pdf'");
  addCol('question_papers', 'file_size', 'INTEGER DEFAULT 0');
  addCol('question_papers', 'file_url', 'TEXT');
  addCol('question_papers', 'file_data', 'TEXT');
  addCol('emergency_broadcasts', 'college_code', "TEXT NOT NULL DEFAULT 'GFIT'");
  addCol('staff', 'on_leave', 'INTEGER DEFAULT 0');
  addCol('staff', 'leave_approved', 'INTEGER DEFAULT 0');
  addCol('staff', 'leave_until', 'INTEGER DEFAULT 0');
  addCol('staff', 'leave_reason', "TEXT DEFAULT ''");
  addCol('reports', 'paused_on_leave', 'INTEGER DEFAULT 0');
  addCol('reports', 'urgent_reassign_requested', 'INTEGER DEFAULT 0');
  addCol('reports', 'media_phash', "TEXT DEFAULT ''");
  addCol('reports', 'audio_data', 'TEXT');
  addCol('reports', 'audio_meta_json', 'TEXT');
  addCol('reports', 'description_analysis_json', 'TEXT');
  addCol('reports', 'forensics_json', 'TEXT');
  addCol('colleges', 'geofence_polygon', "TEXT DEFAULT '[]'");
  addCol('colleges', 'block_coords_json', "TEXT DEFAULT '{}'");
  addCol('colleges', 'wifi_bssids_json', "TEXT DEFAULT '{}'");
}

function pickLeastBusyCoordinator(modKey, collegeCode) {
  const team = collegeCode
    ? db.prepare('SELECT * FROM staff WHERE m = ? AND college_code = ?').all(modKey, collegeCode)
    : db.prepare('SELECT * FROM staff WHERE m = ?').all(modKey);
  if (!team.length) return 'none';
  const openRows = db.prepare("SELECT assigned_to, COUNT(*) as c FROM reports WHERE status != 'Resolved' GROUP BY assigned_to").all();
  const totalRows = db.prepare('SELECT assigned_to, COUNT(*) as c FROM reports GROUP BY assigned_to').all();
  const openMap = Object.fromEntries(openRows.map((x) => [x.assigned_to, x.c]));
  const totalMap = Object.fromEntries(totalRows.map((x) => [x.assigned_to, x.c]));
  team.sort((a, b) => (openMap[a.id] || 0) - (openMap[b.id] || 0) || (totalMap[a.id] || 0) - (totalMap[b.id] || 0));
  return team[0].id;
}

function autoAssignUnassigned(createNotes = true, collegeCode = null) {
  const unassigned = collegeCode
    ? db.prepare("SELECT * FROM reports WHERE (assigned_to IS NULL OR assigned_to = '') AND college_code = ?").all(collegeCode)
    : db.prepare("SELECT * FROM reports WHERE assigned_to IS NULL OR assigned_to = ''").all();
  const rulesRows = db.prepare('SELECT * FROM routing_rules').all();
  const rulesMap = new Map(
    rulesRows.map((r) => [
      r.rule_key.startsWith(`${r.college_code}|`) ? r.rule_key : `${r.college_code}|${r.rule_key}`,
      r.staff_id,
    ])
  );
  const updateStmt = db.prepare('UPDATE reports SET assigned_to = ?, assigned_ids_json = ? WHERE id = ?');
  const noteStmt = db.prepare('INSERT INTO dispatch_notes (college_code, id, to_staff, time, txt) VALUES (?, ?, ?, ?, ?)');

  for (const r of unassigned) {
    const col = r.college_code || 'GFIT';
    const ruleStaff = rulesMap.get(`${col}|${r.mod}|${r.type}`);
    const now = Date.now();
    const rawTeam = db.prepare('SELECT * FROM staff WHERE m = ? AND college_code = ?').all(r.mod, col);
    const allCollegeStaff = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(col);
    const ruleStaffRow = ruleStaff ? allCollegeStaff.find((s) => s.id === ruleStaff) : null;
    const team = rawTeam.filter((s) => !isStaffAbsent(s, now));
    const pool = team.length ? team : rawTeam;
    const openRows = db.prepare("SELECT assigned_to, COUNT(*) as c FROM reports WHERE status != 'Resolved' GROUP BY assigned_to").all();
    const openMap = Object.fromEntries(openRows.map((x) => [x.assigned_to, x.c]));
    pool.sort((a, b) => (openMap[a.id] || 0) - (openMap[b.id] || 0));

    const ids = [];
    if (ruleStaff && ruleStaff !== 'none' && ruleStaffRow && !isStaffAbsent(ruleStaffRow, now)) ids.push(ruleStaff);
    const desired = r.p === 'High' || r.escalated ? 2 : 1;
    for (const c of pool) {
      if (ids.length >= desired) break;
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    const target = ids[0] || 'none';
    const allAbsent = team.length === 0 && rawTeam.length > 0;
    updateStmt.run(target, JSON.stringify(ids), r.id);
    if (allAbsent) {
      db.prepare('UPDATE reports SET paused_on_leave = 1 WHERE id = ?').run(r.id);
    }
    if (createNotes && ids.length) {
      for (const cid of ids) {
        noteStmt.run(col, r.id, cid, Date.now(), `${aiSummary(r)} · Priority: ${r.p}`);
      }
    }
  }
}

function isStaffAbsent(s, now = Date.now()) {
  if (!s || !Number(s.on_leave)) return false;
  if (s.leave_until && Number(s.leave_until) <= now) return false;
  return true;
}

function clearExpiredLeavesAndDelegations(collegeCode) {
  const now = Date.now();
  const expired = db
    .prepare('SELECT id, n FROM staff WHERE college_code = ? AND on_leave = 1 AND leave_until IS NOT NULL AND leave_until > 0 AND leave_until <= ?')
    .all(collegeCode, now);
  if (expired.length) {
    const expIds = expired.map((x) => x.id);
    const updStaff = db.prepare("UPDATE staff SET on_leave = 0, leave_approved = 0, leave_until = 0, leave_reason = '' WHERE id = ?");
    for (const id of expIds) updStaff.run(id);
    const pausedReps = db.prepare("SELECT * FROM reports WHERE college_code = ? AND paused_on_leave = 1 AND status != 'Resolved'").all(collegeCode);
    for (const r of pausedReps) {
      const ids = r.assigned_ids_json ? JSON.parse(r.assigned_ids_json) : [r.assigned_to];
      if (ids.some((id) => expIds.includes(id))) {
        const log = JSON.parse(r.log_json || '[]');
        log.push({ by: ids[0] || 'system', t: 'Coordinator returned from leave — progress resumed.', time: now, st: r.status });
        db.prepare('UPDATE reports SET paused_on_leave = 0, log_json = ? WHERE id = ?').run(JSON.stringify(log), r.id);
      }
    }
  }
  const del = db.prepare('SELECT * FROM admin_delegations WHERE college_code = ?').get(collegeCode);
  if (del && Number(del.active) === 1 && Number(del.expires_at) > 0 && Number(del.expires_at) <= now) {
    db.prepare('UPDATE admin_delegations SET active = 0 WHERE college_code = ?').run(collegeCode);
  }
}

function applyCoordinatorLeaveStatus(collegeCode, staffRow, nextOnLeave, nextApproved, leaveUntil, leaveReason) {
  const now = Date.now();
  db.prepare('UPDATE staff SET on_leave = ?, leave_approved = ?, leave_until = ?, leave_reason = ? WHERE id = ?').run(
    nextOnLeave ? 1 : 0,
    nextApproved ? 1 : 0,
    leaveUntil || 0,
    leaveReason || '',
    staffRow.id
  );
  const openReps = db.prepare("SELECT * FROM reports WHERE college_code = ? AND status != 'Resolved' AND is_spam = 0").all(collegeCode);
  const untilLabel = leaveUntil ? new Date(leaveUntil).toLocaleDateString() : 'return';
  for (const r of openReps) {
    const ids = r.assigned_ids_json ? JSON.parse(r.assigned_ids_json) : [r.assigned_to];
    if (!ids.includes(staffRow.id)) continue;
    const log = JSON.parse(r.log_json || '[]');
    if (nextOnLeave) {
      log.push({
        by: staffRow.id,
        t: `Progress paused — ${staffRow.n} is on leave until ${untilLabel}. Request another coordinator in My Reports if urgent.`,
        time: now,
        st: 'Paused (On Leave)',
      });
      db.prepare('UPDATE reports SET paused_on_leave = 1, log_json = ? WHERE id = ?').run(JSON.stringify(log), r.id);
      db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread, target_role, target_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)').run(
        `N${now}_${Math.floor(Math.random() * 1000)}`,
        collegeCode,
        'Coordinator On Leave',
        `⏸️ Coordinator On Leave (${r.type})`,
        `${staffRow.n} is absent until ${untilLabel}. Your report progress is paused.`,
        now,
        'student',
        r.sid
      );
    } else if (Number(r.paused_on_leave) === 1) {
      log.push({ by: staffRow.id, t: `${staffRow.n} returned to campus — report progress resumed.`, time: now, st: r.status });
      db.prepare('UPDATE reports SET paused_on_leave = 0, log_json = ? WHERE id = ?').run(JSON.stringify(log), r.id);
    }
  }
}

function seedTwoIsolatedColleges() {
  const legacyCheck = db.prepare("SELECT code FROM colleges WHERE code = 'CAMPUS01'").get();
  if (legacyCheck) {
    // Migrate away from old 6-college mock dataset to clean isolated 2-college dataset
    db.exec(`
      DELETE FROM dispatch_notes;
      DELETE FROM notifications;
      DELETE FROM announcements;
      DELETE FROM trusted_contacts;
      DELETE FROM counselling_bookings;
      DELETE FROM otp_codes;
      DELETE FROM emergency_broadcasts;
      DELETE FROM question_papers;
      DELETE FROM ride_pools;
      DELETE FROM sos_alerts;
      DELETE FROM reports;
      DELETE FROM routing_rules;
      DELETE FROM staff;
      DELETE FROM students;
      DELETE FROM colleges;
    `);
  }

  const collegeCount = db.prepare('SELECT COUNT(*) as c FROM colleges').get().c;
  if (collegeCount > 0) return;

  const now = Date.now();
  const twoColleges = [
    ['GFIT', 'Greenfield Institute of Technology', 'Hyderabad, Telangana', 1, { student: true, coordinator: true, admin: true }, sha256('a|GFIT|1234')],
    ['HCE', 'Horizon College of Engineering', 'Bengaluru, Karnataka', 1, { student: true, coordinator: true, admin: true }, sha256('a|HCE|1234')],
  ];
  const insCol = db.prepare(
    'INSERT INTO colleges (code, name, city, enabled, services_json, admin_hash) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const c of twoColleges) insCol.run(c[0], c[1], c[2], c[3], JSON.stringify(c[4]), c[5]);

  const wingsCount = db.prepare('SELECT COUNT(*) as c FROM wings').get().c;
  if (wingsCount === 0) {
    const insertWing = db.prepare(
      'INSERT INTO wings (key_name, n, s, ic, c, route_to, types_json, act) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const w of Object.values(DEFAULT_MODS)) {
      insertWing.run(w.key, w.n, w.s, w.ic, w.c, w.to, JSON.stringify(w.types), w.act);
    }
  }

  // Separate Student Directories (No cross-college access)
  const students = [
    ['GF101', 'Aarav Sharma', '9000000001', 'GFIT', 'Greenfield Institute of Technology', 'Computer Science', '3rd Year', sha256('s|9000000001|1234')],
    ['GF102', 'Diya Nair', '9000000002', 'GFIT', 'Greenfield Institute of Technology', 'Electronics & Comm', '2nd Year', sha256('s|9000000002|1234')],
    ['HC101', 'Rohan Verma', '8000000001', 'HCE', 'Horizon College of Engineering', 'Information Science', '3rd Year', sha256('s|8000000001|1234')],
    ['HC102', 'Meera Kulkarni', '8000000002', 'HCE', 'Horizon College of Engineering', 'Mechanical Engg', '2nd Year', sha256('s|8000000002|1234')],
  ];
  const insStu = db.prepare(
    'INSERT INTO students (sid, name, mobile, college_code, college_name, department, year, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const s of students) insStu.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], now);

  db.prepare('INSERT INTO trusted_contacts (student_sid, name, ph, rel) VALUES (?, ?, ?, ?)').run('GF101', 'Parent (GFIT)', '9000000099', 'Parent');
  db.prepare('INSERT INTO trusted_contacts (student_sid, name, ph, rel) VALUES (?, ?, ?, ?)').run('HC101', 'Parent (HCE)', '8000000099', 'Parent');

  // Separate Coordinator Rosters per college (temp password: 1234) — 2 per wing
  const staffList = [
    ['GF-H1', 'GFIT', 'Capt. Rao', 'Chief Security Officer', 'green', '9111100001', 'GF-C1', sha256('k|GF-C1|1234'), 1],
    ['GF-H2', 'GFIT', 'Ms. Priya Devi', 'Green Campus Coordinator', 'green', '9111100011', 'GF-C1B', sha256('k|GF-C1B|1234'), 1],
    ['GF-D1', 'GFIT', 'Dr. Prasad', 'Campus Discipline Head', 'drug', '9111100002', 'GF-C2', sha256('k|GF-C2|1234'), 0],
    ['GF-D2', 'GFIT', 'Mr. Venkat Rao', 'Anti-Drug Cell Officer', 'drug', '9111100012', 'GF-C2B', sha256('k|GF-C2B|1234'), 0],
    ['GF-W1', 'GFIT', 'Prof. Meera', 'Women’s Cell Head', 'women', '9111100003', 'GF-C3', sha256('k|GF-C3|1234'), 0],
    ['GF-W2', 'GFIT', 'Dr. Lakshmi Nair', 'Subhadra Shakti Coordinator', 'women', '9111100013', 'GF-C3B', sha256('k|GF-C3B|1234'), 0],
    ['GF-C1', 'GFIT', 'Dr. Anil', 'Student Counsellor', 'well', '9111100004', 'GF-C4', sha256('k|GF-C4|1234'), 0],
    ['GF-C2', 'GFIT', 'Ms. Sneha Iyer', 'Wellbeing Coordinator', 'well', '9111100014', 'GF-C4B', sha256('k|GF-C4B|1234'), 0],
    ['GF-M1', 'GFIT', 'Dr. Rahul', 'Campus Doctor', 'medical', '9111100005', 'GF-C5', sha256('k|GF-C5|1234'), 0],
    ['GF-M2', 'GFIT', 'Nurse Kavita', 'Medical Emergency Nurse', 'medical', '9111100015', 'GF-C5B', sha256('k|GF-C5B|1234'), 0],
    ['HC-H1', 'HCE', 'Inspector Kiran', 'Campus Security Lead', 'green', '8111100001', 'HC-C1', sha256('k|HC-C1|1234'), 1],
    ['HC-H2', 'HCE', 'Mr. Ramesh Babu', 'Green Campus Officer', 'green', '8111100011', 'HC-C1B', sha256('k|HC-C1B|1234'), 1],
    ['HC-D1', 'HCE', 'Prof. Arvind', 'Chief Proctor', 'drug', '8111100002', 'HC-C2', sha256('k|HC-C2|1234'), 0],
    ['HC-D2', 'HCE', 'Ms. Shalini Rao', 'Vigilance Coordinator', 'drug', '8111100012', 'HC-C2B', sha256('k|HC-C2B|1234'), 0],
    ['HC-W1', 'HCE', 'Ms. Kavya', 'Women’s Safety Officer', 'women', '8111100003', 'HC-C3', sha256('k|HC-C3|1234'), 0],
    ['HC-W2', 'HCE', 'Prof. Anitha', 'Subhadra Shakti Officer', 'women', '8111100013', 'HC-C3B', sha256('k|HC-C3B|1234'), 0],
    ['HC-C1', 'HCE', 'Dr. Sneha', 'Wellbeing Counsellor', 'well', '8111100004', 'HC-C4', sha256('k|HC-C4|1234'), 0],
    ['HC-C2', 'HCE', 'Mr. Vivek Joshi', 'Peer Support Lead', 'well', '8111100014', 'HC-C4B', sha256('k|HC-C4B|1234'), 0],
    ['HC-M1', 'HCE', 'Nurse Priya', 'Medical Officer', 'medical', '8111100005', 'HC-C5', sha256('k|HC-C5|1234'), 0],
    ['HC-M2', 'HCE', 'Dr. Karthik', 'Emergency Physician', 'medical', '8111100015', 'HC-C5B', sha256('k|HC-C5B|1234'), 0],
  ];
  const insStaff = db.prepare(
    'INSERT INTO staff (id, college_code, n, r, m, ph, cid, pwh, sos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const st of staffList) insStaff.run(...st);

  db.prepare('INSERT INTO routing_rules (rule_key, college_code, staff_id) VALUES (?, ?, ?)').run('GFIT|women|Unsafe area', 'GFIT', 'GF-H1');
  db.prepare('INSERT INTO routing_rules (rule_key, college_code, staff_id) VALUES (?, ?, ?)').run('HCE|women|Unsafe area', 'HCE', 'HC-H1');

  // Minimal isolated sample reports per college
  const sampleReports = [
    ['R1001', 'GFIT', 'green', 'Water leakage', 'Tap leaking continuously in Block C washroom', 'Block C', 'In review', now - 86400000, 0, 'Aarav Sharma', 'GF101', '9000000001', 'GF-H1', JSON.stringify(['GF-H1', 'GF-H2']), 0],
    ['R1002', 'GFIT', 'women', 'Unsafe area', 'Street light out near Main Gate pathway', 'Main gate', 'Received', now - 43200000, 1, 'Diya Nair', 'GF102', '9000000002', 'GF-W1', JSON.stringify(['GF-W1', 'GF-W2']), 1],
    ['R2001', 'HCE', 'green', 'Electricity overuse', 'Lab ACs left running overnight in Block C', 'Block C', 'In review', now - 72000000, 0, 'Rohan Verma', 'HC101', '8000000001', 'HC-H1', JSON.stringify(['HC-H1', 'HC-H2']), 0],
    ['R2002', 'HCE', 'medical', 'Injury or accident', 'Minor sprain at North Campus Ground', 'Ground', 'Resolved', now - 36000000, 0, 'Meera Kulkarni', 'HC102', '8000000002', 'HC-M1', JSON.stringify(['HC-M1', 'HC-M2']), 0],
  ];
  const insRep = db.prepare(
    `INSERT INTO reports (id, college_code, mod, type, text, loc, status, time, anon, by_name, sid, mobile, photo, assigned_to, assigned_ids_json, man, escalated, p, tag, lang, log_json, chat_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?, ?, ?, '[]', '[]')`
  );
  for (const r of sampleReports) {
    const tr = triage(r[2], r[3], r[4]);
    insRep.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], tr.p, tr.tag, tr.lang);
  }

  // Isolated Ride Pools per college
  const insRide = db.prepare(
    'INSERT INTO ride_pools (id, college_code, student_sid, driver_name, driver_mobile, mode, from_loc, to_loc, departure_time, seats_total, seats_left, vehicle_info, notes, status, passengers_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insRide.run('RP101', 'GFIT', 'GF101', 'Aarav Sharma', '9000000001', 'Bike', 'Madhapur Metro', 'GFIT Main Gate', '08:20 AM', 1, 1, 'Activa 6G', 'Spare helmet available', 'Open', '[]', now - 3600000);
  insRide.run('RP102', 'GFIT', 'GF102', 'Diya Nair', '9000000002', 'Car', 'Gachibowli', 'GFIT Campus', '08:05 AM', 3, 2, 'Baleno', 'Split fuel equally', 'Open', '[]', now - 1800000);
  insRide.run('RP201', 'HCE', 'HC101', 'Rohan Verma', '8000000001', 'Car', 'Indiranagar', 'HCE Campus Gate', '08:15 AM', 3, 3, 'Swift', 'Morning campus pool', 'Open', '[]', now - 2400000);

  // Isolated PYQ Question Papers per college
  const insPaper = db.prepare(
    'INSERT INTO question_papers (id, college_code, title, subject_code, subject_name, department, semester, exam_year, exam_type, uploaded_by, uploader_sid, summary_topics, questions_json, downloads, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insPaper.run(
    'PYQ101',
    'GFIT',
    'Data Structures & Algorithms',
    'CS301',
    'Data Structures & Algorithms',
    'CSE',
    'Sem 3',
    '2024',
    'End-Sem',
    'Aarav Sharma',
    'GF101',
    'Trees, Graphs, AVL, Dijkstra, Hashing',
    JSON.stringify(['1. Compare BFS and DFS complexity.', '2. Trace AVL rotations on 14, 17, 11, 7, 53.']),
    18,
    now - 86400000
  );
  insPaper.run(
    'PYQ201',
    'HCE',
    'Operating Systems',
    'IS402',
    'Operating Systems',
    'CSE',
    'Sem 4',
    '2024',
    'End-Sem',
    'Rohan Verma',
    'HC101',
    'Deadlocks, Banker Algorithm, Paging, Virtual Memory',
    JSON.stringify(['1. Compare FIFO, LRU, and Optimal page replacement.', '2. Solve Banker safety sequence.']),
    14,
    now - 72000000
  );

  // Isolated notifications & announcements
  const insNotif = db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insNotif.run('N101', 'GFIT', 'College Announcement', 'GFIT Safety Portal Ready', 'Welcome to Greenfield Institute of Technology CampusGuard.', now - 1800000, 1);
  insNotif.run('N201', 'HCE', 'College Announcement', 'HCE Safety Portal Ready', 'Welcome to Horizon College of Engineering CampusGuard.', now - 1800000, 1);

  const insAnn = db.prepare('INSERT INTO announcements (college_code, text, time, dismissed) VALUES (?, ?, ?, 0)');
  insAnn.run('GFIT', 'Welcome to Greenfield Institute of Technology. Log any campus, safety, or green commute update in 30 seconds.', now - 3600000);
  insAnn.run('HCE', 'Welcome to Horizon College of Engineering. Report campus incidents or join student carpools safely.', now - 3600000);
}

ensureCollegeCodeColumns();
seedTwoIsolatedColleges();

module.exports = {
  db,
  pickLeastBusyCoordinator,
  autoAssignUnassigned,
  isStaffAbsent,
  clearExpiredLeavesAndDelegations,
  applyCoordinatorLeaveStatus,
};
