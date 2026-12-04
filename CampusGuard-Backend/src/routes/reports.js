const express = require('express');
const { db, autoAssignUnassigned } = require('../db');
const { triage, campusOf } = require('../constants');
const { mapReport, mapStaffPublic } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, requireRole('student'), (req, res) => {
  const { mod, type, text, loc, anon, photo } = req.body;
  if (!mod || !type || !text || String(text).trim().length < 8) {
    return res.status(400).json({ error: 'Category, issue type, and description (min 8 chars) are required' });
  }
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!stu) return res.status(404).json({ error: 'Student not found' });

  const count = db.prepare('SELECT COUNT(*) as c FROM reports').get().c;
  const id = `R${1001 + count}`;
  const tr = triage(mod, type, text);
  const now = Date.now();
  const location = loc || 'Hostel A';

  db.prepare(
    `INSERT INTO reports (id, mod, type, text, loc, status, time, anon, by_name, sid, mobile, photo, assigned_to, man, escalated, p, tag, lang, log_json, chat_json)
     VALUES (?, ?, ?, ?, ?, 'Received', ?, ?, ?, ?, ?, ?, NULL, 0, 0, ?, ?, ?, '[]', '[]')`
  ).run(id, mod, type, String(text).trim(), location, now, anon ? 1 : 0, stu.name, stu.sid, stu.mobile, photo || null, tr.p, tr.tag, tr.lang);

  autoAssignUnassigned(true);

  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  const staffRow = row.assigned_to ? db.prepare('SELECT * FROM staff WHERE id = ?').get(row.assigned_to) : null;
  const openCount = staffRow
    ? db.prepare("SELECT COUNT(*) as c FROM reports WHERE assigned_to = ? AND status != 'Resolved'").get(staffRow.id).c
    : 0;

  db.prepare('INSERT INTO notifications (id, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    'Report Update',
    `Report ${id} Received`,
    `${type} at ${campusOf(location)} — ${location} assigned to ${staffRow ? staffRow.n : 'Administration'}.`,
    now
  );

  return res.status(201).json({
    report: mapReport(row, true),
    assignedCoordinator: staffRow ? mapStaffPublic(staffRow) : null,
    coordinatorOpenCount: openCount,
  });
});

router.post('/:id/ack', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const log = JSON.parse(row.log_json || '[]');
  const actor = req.auth.staffId || 'admin';
  const now = Date.now();
  log.push({
    by: actor,
    t: 'Okay — Coordinator acknowledged the report and started reviewing the issue.',
    time: now,
    st: 'In review',
  });
  db.prepare("UPDATE reports SET status = 'In review', log_json = ? WHERE id = ?").run(JSON.stringify(log), row.id);
  db.prepare('INSERT INTO notifications (id, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    'Report Update',
    `Report ${row.id} Acknowledged`,
    `Coordinator acknowledged your ${row.type} report and moved it to In review.`,
    now
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/update', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const text = String(req.body.text || '').trim();
  const resolve = Boolean(req.body.resolve);
  if (text.length < 4) return res.status(400).json({ error: 'Please enter a brief update or resolution note first' });

  const nextStatus = resolve ? 'Resolved' : 'In review';
  const log = JSON.parse(row.log_json || '[]');
  const now = Date.now();
  log.push({ by: req.auth.staffId || 'admin', t: text, time: now, st: nextStatus });

  db.prepare('UPDATE reports SET status = ?, log_json = ? WHERE id = ?').run(nextStatus, JSON.stringify(log), row.id);
  db.prepare('INSERT INTO notifications (id, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    'Report Update',
    `Report ${row.id} ${nextStatus}`,
    text,
    now
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/escalate', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const log = JSON.parse(row.log_json || '[]');
  const now = Date.now();
  log.push({
    by: req.auth.staffId || 'admin',
    t: 'Escalated to Administration & Chief Security Officer for immediate intervention.',
    time: now,
    st: row.status,
  });

  db.prepare("UPDATE reports SET escalated = 1, p = 'High', log_json = ? WHERE id = ?").run(JSON.stringify(log), row.id);
  db.prepare('INSERT INTO dispatch_notes (id, to_staff, time, txt) VALUES (?, ?, ?, ?)').run(
    row.id,
    row.assigned_to || 'H1',
    now,
    `⚠️ ESCALATED INCIDENT: ${row.type} at ${row.loc} (${campusOf(row.loc)}): ${row.text.slice(0, 80)}`
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/chat', authenticate, (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Message text required' });

  const chat = JSON.parse(row.chat_json || '[]');
  const senderLabel = req.auth.role === 'student' ? 'You' : 'Coordinator';
  chat.push({ f: senderLabel, t: text, time: Date.now() });
  db.prepare('UPDATE reports SET chat_json = ? WHERE id = ?').run(JSON.stringify(chat), row.id);

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, req.auth.role === 'student') });
});

router.post('/:id/rate', authenticate, requireRole('student'), (req, res) => {
  const rate = parseInt(req.body.rate, 10);
  if (!rate || rate < 1 || rate > 5) return res.status(400).json({ error: 'Rating must be 1 to 5' });
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  db.prepare('UPDATE reports SET rate = ? WHERE id = ?').run(rate, row.id);
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, true) });
});

router.patch('/:id', authenticate, requireRole('admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const { status, assignedTo } = req.body;
  if (status && ['Received', 'In review', 'Resolved'].includes(status)) {
    db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, row.id);
  }
  if (assignedTo !== undefined) {
    const val = assignedTo || 'none';
    db.prepare('UPDATE reports SET assigned_to = ?, man = 1 WHERE id = ?').run(val, row.id);
    if (assignedTo) {
      db.prepare('INSERT INTO dispatch_notes (id, to_staff, time, txt) VALUES (?, ?, ?, ?)').run(
        row.id,
        assignedTo,
        Date.now(),
        `${row.type} at ${row.loc} (${campusOf(row.loc)}): ${row.text.slice(0, 80)} · Priority: ${row.p}`
      );
    }
  }
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

module.exports = router;
