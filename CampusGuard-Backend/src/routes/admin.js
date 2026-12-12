const express = require('express');
const { db, autoAssignUnassigned, applyCoordinatorLeaveStatus, clearExpiredLeavesAndDelegations } = require('../db');
const { CAMPUSES, LOCS, COLLEGE_NAME, campusOf, sha256 } = require('../constants');
const { mapStaffPublic, mapWing } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

function requireAdminOrTempCsv(req, res, next) {
  if (req.auth?.role === 'admin') return next();
  const collegeCode = (req.auth?.collegeCode || 'GFIT').toUpperCase();
  clearExpiredLeavesAndDelegations(collegeCode);
  const del = db.prepare('SELECT * FROM admin_delegations WHERE college_code = ?').get(collegeCode);
  const isActingTempAdmin = Boolean(
    req.auth?.role === 'coordinator' &&
      req.auth?.staffId &&
      del &&
      Number(del.active) === 1 &&
      del.staff_id === req.auth.staffId &&
      (!del.expires_at || Number(del.expires_at) > Date.now())
  );
  if (isActingTempAdmin && req.method === 'GET' && req.path === '/export-csv') {
    return next();
  }
  return res.status(403).json({
    error: isActingTempAdmin
      ? 'Read-only Temporary Admin: only viewing allowed sections and downloading CSV are permitted.'
      : 'Insufficient role permissions',
  });
}

router.post('/delegation', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = (req.auth.collegeCode || 'GFIT').toUpperCase();
  const active = Boolean(req.body.active);
  const staffId = String(req.body.staffId || '').trim();
  const allowedFeatures = Array.isArray(req.body.allowedFeatures)
    ? req.body.allowedFeatures
    : ['overview', 'campus', 'reports', 'history', 'ops', 'smartlib'];
  const days = Math.max(1, Math.min(7, parseInt(req.body.days, 10) || 1));
  const now = Date.now();
  let staffName = '';
  if (active) {
    if (!staffId) return res.status(400).json({ error: 'Select a coordinator to assign as Temporary Admin' });
    const stf = db.prepare('SELECT id, n FROM staff WHERE id = ? AND college_code = ?').get(staffId, collegeCode);
    if (!stf) return res.status(404).json({ error: 'Selected coordinator not found' });
    staffName = stf.n;
  }
  const expiresAt = active ? now + days * 86400000 : 0;
  db.prepare(
    `INSERT INTO admin_delegations (college_code, active, staff_id, staff_name, allowed_features, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(college_code) DO UPDATE SET active = excluded.active, staff_id = excluded.staff_id, staff_name = excluded.staff_name, allowed_features = excluded.allowed_features, expires_at = excluded.expires_at, created_at = excluded.created_at`
  ).run(collegeCode, active ? 1 : 0, active ? staffId : '', staffName, JSON.stringify(allowedFeatures), expiresAt, now);
  return res.json({
    adminDelegation: active ? { active: true, staffId, staffName, allowedFeatures, expiresAt, createdAt: now } : null,
  });
});

router.post('/staff/:id/leave', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = (req.auth.collegeCode || 'GFIT').toUpperCase();
  const stf = db.prepare('SELECT * FROM staff WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!stf) return res.status(404).json({ error: 'Coordinator not found' });
  const leaveApproved = Boolean(req.body.leaveApproved);
  const onLeave = leaveApproved && Boolean(req.body.onLeave);
  const days = Math.max(1, Math.min(30, parseInt(req.body.days, 10) || 1));
  const now = Date.now();
  const leaveUntil = leaveApproved ? now + days * 86400000 : 0;
  const reason = String(req.body.leaveReason || (leaveApproved ? `Verified leave (${days} day${days > 1 ? 's' : ''})` : '')).trim();
  applyCoordinatorLeaveStatus(collegeCode, stf, onLeave, leaveApproved, leaveUntil, reason);
  const staff = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(collegeCode).map(mapStaffPublic);
  return res.json({ staff });
});

router.post('/rebalance', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const info = db
    .prepare("UPDATE reports SET assigned_to = NULL WHERE college_code = ? AND status != 'Resolved' AND man = 0")
    .run(collegeCode);
  autoAssignUnassigned(false, collegeCode);
  return res.json({ rebalanced: info.changes });
});

router.post('/staff', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const n = String(req.body.name || '').trim();
  const r = String(req.body.role || '').trim();
  const ph = String(req.body.ph || '').trim();
  const m = String(req.body.mod || 'green').trim();
  if (!n || !r || !/^\d{10}$/.test(ph)) {
    return res.status(400).json({ error: 'Enter full name, role, and 10-digit mobile number' });
  }
  const cid = `${collegeCode.slice(0, 2)}-C${Math.floor(10 + Math.random() * 90)}`;
  const tempPassword = Math.random().toString(36).slice(2, 10);
  const id = `X${Date.now() % 100000}`;
  const pwh = sha256(`k|${cid}|${tempPassword}`);

  db.prepare('INSERT INTO staff (id, college_code, n, r, m, ph, cid, pwh, sos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)').run(
    id,
    collegeCode,
    n,
    r,
    m,
    ph,
    cid,
    pwh
  );

  const staff = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(collegeCode).map(mapStaffPublic);
  return res.status(201).json({
    staffMember: staff.find((x) => x.id === id),
    cid,
    tempPassword,
    staff,
  });
});

router.delete('/staff/:id', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  db.prepare('DELETE FROM staff WHERE id = ? AND college_code = ?').run(req.params.id, collegeCode);
  db.prepare("UPDATE reports SET assigned_to = NULL WHERE college_code = ? AND assigned_to = ? AND status != 'Resolved'").run(
    collegeCode,
    req.params.id
  );
  autoAssignUnassigned(false, collegeCode);
  const staff = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(collegeCode).map(mapStaffPublic);
  return res.json({ staff });
});

router.post('/wings', authenticate, requireRole('admin'), (req, res) => {
  const n = String(req.body.name || '').trim();
  const ic = String(req.body.icon || '📌').trim() || '📌';
  const typesRaw = Array.isArray(req.body.types)
    ? req.body.types
    : String(req.body.types || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

  if (!n || !typesRaw.length) {
    return res.status(400).json({ error: 'Enter wing name and at least one issue type' });
  }

  const key = `x${Date.now() % 10000}`;
  const palette = ['#0d9488', '#ca8a04', '#9333ea', '#ea580c'];
  const count = db.prepare('SELECT COUNT(*) as c FROM wings').get().c;
  const color = palette[count % palette.length];
  const types = [...typesRaw, 'Other'];

  db.prepare('INSERT INTO wings (key_name, n, s, ic, c, route_to, types_json, act) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    key,
    n,
    `Reported to ${n}`,
    ic,
    color,
    `${n} team`,
    JSON.stringify(types),
    'Wing coordinator to inspect and respond promptly'
  );

  const wingsRows = db.prepare('SELECT * FROM wings').all();
  return res.status(201).json({
    wings: Object.fromEntries(wingsRows.map((w) => [w.key_name, mapWing(w)])),
  });
});

router.put('/rules', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const { ruleKey, staffId } = req.body;
  if (!ruleKey) return res.status(400).json({ error: 'ruleKey required' });
  const scopedKey = `${collegeCode}|${ruleKey}`;
  if (staffId) {
    db.prepare(
      'INSERT INTO routing_rules (rule_key, college_code, staff_id) VALUES (?, ?, ?) ON CONFLICT(rule_key) DO UPDATE SET staff_id = excluded.staff_id'
    ).run(scopedKey, collegeCode, staffId);
  } else {
    db.prepare('DELETE FROM routing_rules WHERE rule_key = ?').run(scopedKey);
  }
  const [mod, type] = String(ruleKey).split('|');
  db.prepare("UPDATE reports SET assigned_to = NULL WHERE college_code = ? AND status != 'Resolved' AND man = 0 AND mod = ? AND type = ?").run(
    collegeCode,
    mod,
    type
  );
  autoAssignUnassigned(false, collegeCode);

  const rules = Object.fromEntries(
    db
      .prepare('SELECT rule_key, staff_id FROM routing_rules WHERE college_code = ?')
      .all(collegeCode)
      .map((x) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id])
  );
  return res.json({ rules });
});

router.post('/announcements', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const col = db.prepare('SELECT name FROM colleges WHERE code = ?').get(collegeCode);
  const colName = col ? col.name : COLLEGE_NAME;
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Write the announcement text first' });
  const now = Date.now();
  db.prepare('INSERT INTO announcements (college_code, text, time, dismissed) VALUES (?, ?, ?, 0)').run(collegeCode, text, now);
  db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    collegeCode,
    'College Announcement',
    colName,
    text,
    now
  );
  return res.status(201).json({ ann: { text, time: now }, annDismissed: false });
});

router.get('/export-csv', authenticate, requireAdminOrTempCsv, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const wings = Object.fromEntries(db.prepare('SELECT key_name, n FROM wings').all().map((w) => [w.key_name, w.n]));
  const staff = Object.fromEntries(
    db.prepare('SELECT id, n FROM staff WHERE college_code = ?').all(collegeCode).map((s) => [s.id, s.n])
  );
  const rows = db.prepare('SELECT * FROM reports WHERE college_code = ? ORDER BY time DESC').all(collegeCode);
  const header = 'id,wing,issue,campus,block,priority,status,coordinator,reporter,time';
  const lines = rows.map((r) =>
    [
      r.id,
      wings[r.mod] || r.mod,
      r.type,
      campusOf(r.loc),
      r.loc,
      r.p,
      r.status,
      staff[r.assigned_to] || 'Unassigned',
      r.anon ? 'Anonymous' : r.by_name,
      new Date(r.time).toISOString(),
    ]
      .map((x) => `"${String(x).replace(/"/g, '')}"`)
      .join(',')
  );
  return res.json({ csv: [header, ...lines].join('\n') });
});

router.post('/ai-chat', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const col = db.prepare('SELECT name FROM colleges WHERE code = ?').get(collegeCode);
  const colName = col ? col.name : COLLEGE_NAME;
  const q = String(req.body.query || '').toLowerCase();
  const R = db.prepare('SELECT * FROM reports WHERE college_code = ?').all(collegeCode);
  const staff = Object.fromEntries(
    db.prepare('SELECT id, n FROM staff WHERE college_code = ?').all(collegeCode).map((s) => [s.id, s.n])
  );
  const open = R.filter((r) => r.status !== 'Resolved');
  const hi = open.filter((r) => r.p === 'High');
  const resCount = R.filter((r) => r.status === 'Resolved').length;
  const locCnt = {};
  R.forEach((r) => {
    locCnt[r.loc] = (locCnt[r.loc] || 0) + 1;
  });
  const topBlock = Object.entries(locCnt).sort((a, b) => b[1] - a[1])[0] || ['None', 0];

  let answer = '';
  if (/high|urgent|priority|critical/.test(q)) {
    answer =
      `There are currently ${hi.length} open High-Priority reports:\n` +
      (hi.map((r) => `• ${r.id}: ${r.type} at ${r.loc} (${campusOf(r.loc)}) — assigned to ${staff[r.assigned_to] || 'Unassigned'}`).join('\n') ||
        '• None open right now.');
  } else if (/block|hotspot|campus|where|most/.test(q)) {
    answer =
      `Top reporting block is ${topBlock[0]} (${campusOf(topBlock[0])}) with ${topBlock[1]} reports.\nCampus breakdown:\n` +
      Object.entries(CAMPUSES)
        .map(([c, bs]) => `• ${c}: ${R.filter((r) => bs.includes(r.loc)).length} reports`)
        .join('\n');
  } else if (/sos|escalat/.test(q)) {
    const act = db.prepare("SELECT COUNT(*) as c FROM sos_alerts WHERE college_code = ? AND status = 'Active'").get(collegeCode).c;
    const escN = open.filter((r) => r.escalated).length;
    answer = `Active SOS Alerts: ${act}.\nEscalated Open Reports: ${escN}.\nTotal Pending Reports: ${open.length}.`;
  } else if (/resolv|rate|stat|summary|overview/.test(q)) {
    const rate = R.length ? Math.round((resCount / R.length) * 100) : 0;
    answer = `${colName} Summary:\n• Total Reports: ${R.length}\n• Resolved: ${resCount} (${rate}%)\n• Pending: ${open.length}\n• High Priority Open: ${hi.length}`;
  } else {
    answer = `Here is the live status for ${colName}: ${R.length} total reports (${resCount} resolved, ${open.length} pending). ${topBlock[0]} has the highest activity (${topBlock[1]} reports). Ask about "high priority", "hotspots", "SOS", or "resolution rate".`;
  }

  return res.json({ answer });
});

module.exports = router;
