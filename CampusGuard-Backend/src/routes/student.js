const express = require('express');
const { db, applyCoordinatorLeaveStatus, clearExpiredLeavesAndDelegations } = require('../db');
const { mapStudent, mapStaffPublic, getBootstrapPayload } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/bootstrap', authenticate, (req, res) => {
  return res.json(getBootstrapPayload(req.auth));
});

router.put('/student/profile', authenticate, requireRole('student'), (req, res) => {
  const { name, email, mobile, college, sid, department, year, address, emergencyContact, photo, anonDefault, liveDefault } =
    req.body;
  const current = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!current) return res.status(404).json({ error: 'Student not found' });

  if (name !== undefined && !String(name).trim()) return res.status(400).json({ error: 'Please enter your full name' });
  if (mobile && !/^\d{10}$/.test(mobile)) return res.status(400).json({ error: 'Mobile number must contain 10 digits' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  if (emergencyContact && !/^\d{10}$/.test(emergencyContact)) {
    return res.status(400).json({ error: 'Emergency contact must contain 10 digits' });
  }

  db.prepare(
    `UPDATE students SET name = ?, email = ?, mobile = ?, college_name = ?, department = ?, year = ?, address = ?, emergency_contact = ?, photo = ?, anon_default = ?, live_default = ? WHERE sid = ?`
  ).run(
    name !== undefined ? String(name).trim() : current.name,
    email !== undefined ? String(email).trim() : current.email,
    mobile !== undefined ? String(mobile).trim() : current.mobile,
    college !== undefined ? String(college).trim() : current.college_name,
    department !== undefined ? department : current.department,
    year !== undefined ? year : current.year,
    address !== undefined ? String(address).trim() : current.address,
    emergencyContact !== undefined ? String(emergencyContact).trim() : current.emergency_contact,
    photo !== undefined ? photo : current.photo,
    anonDefault !== undefined ? (anonDefault ? 1 : 0) : current.anon_default,
    liveDefault !== undefined ? (liveDefault ? 1 : 0) : current.live_default,
    req.auth.sid
  );

  const updated = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  return res.json({ user: mapStudent(updated) });
});

router.post('/contacts', authenticate, requireRole('student'), (req, res) => {
  const name = String(req.body.name || '').trim();
  const ph = String(req.body.ph || '').trim();
  const rel = String(req.body.rel || 'Friend').trim();
  if (!name || !/^\d{10}$/.test(ph)) {
    return res.status(400).json({ error: 'Enter a valid name and 10-digit mobile number' });
  }
  const existing = db.prepare('SELECT * FROM trusted_contacts WHERE student_sid = ?').all(req.auth.sid);
  if (existing.length >= 6) return res.status(400).json({ error: 'Maximum 6 contacts allowed' });

  const info = db
    .prepare('INSERT INTO trusted_contacts (student_sid, name, ph, rel) VALUES (?, ?, ?, ?)')
    .run(req.auth.sid, name, ph, rel);

  const contacts = db.prepare('SELECT id, name, ph, rel FROM trusted_contacts WHERE student_sid = ? ORDER BY id ASC').all(req.auth.sid);
  return res.status(201).json({ id: info.lastInsertRowid, contacts });
});

router.delete('/contacts/:id', authenticate, requireRole('student'), (req, res) => {
  db.prepare('DELETE FROM trusted_contacts WHERE id = ? AND student_sid = ?').run(req.params.id, req.auth.sid);
  const contacts = db.prepare('SELECT id, name, ph, rel FROM trusted_contacts WHERE student_sid = ? ORDER BY id ASC').all(req.auth.sid);
  return res.json({ contacts });
});

router.post('/counselling/book', authenticate, requireRole('student'), (req, res) => {
  const slot = String(req.body.slot || '').trim();
  if (!slot) return res.status(400).json({ error: 'Slot is required' });
  db.prepare(
    'INSERT INTO counselling_bookings (student_sid, slot, time) VALUES (?, ?, ?) ON CONFLICT(student_sid) DO UPDATE SET slot = excluded.slot, time = excluded.time'
  ).run(req.auth.sid, slot, Date.now());
  return res.json({ booking: slot });
});

router.delete('/counselling/book', authenticate, requireRole('student'), (req, res) => {
  db.prepare('DELETE FROM counselling_bookings WHERE student_sid = ?').run(req.auth.sid);
  return res.json({ booking: null });
});

router.post('/notifications/read-all', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  db.prepare('UPDATE notifications SET unread = 0 WHERE college_code = ?').run(collegeCode);
  return res.json({ ok: true });
});

router.post('/notifications/:id/read', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  db.prepare('UPDATE notifications SET unread = 0 WHERE id = ? AND college_code = ?').run(req.params.id, collegeCode);
  return res.json({ ok: true });
});

router.post('/announcements/dismiss', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  db.prepare('UPDATE announcements SET dismissed = 1 WHERE college_code = ?').run(collegeCode);
  return res.json({ ok: true });
});

router.post('/coordinator/leave', authenticate, requireRole('coordinator'), (req, res) => {
  const collegeCode = (req.auth.collegeCode || 'GFIT').toUpperCase();
  clearExpiredLeavesAndDelegations(collegeCode);
  const me = db.prepare('SELECT * FROM staff WHERE id = ? AND college_code = ?').get(req.auth.staffId, collegeCode);
  if (!me) return res.status(404).json({ error: 'Coordinator profile not found' });
  const nextOnLeave = Boolean(req.body.onLeave);
  const now = Date.now();
  if (nextOnLeave && !Number(me.leave_approved)) {
    return res.status(403).json({
      error: 'Leave letter verification required: Admin must add you to the On-Leave Verified list first.',
    });
  }
  const reqDays = Math.max(1, Math.min(30, parseInt(req.body.days, 10) || 1));
  const maxUntil = me.leave_until ? Number(me.leave_until) : now + reqDays * 86400000;
  const computedUntil = nextOnLeave ? Math.min(maxUntil, now + reqDays * 86400000) : 0;
  const reason = String(req.body.reason ?? me.leave_reason ?? 'Approved leave').trim();
  applyCoordinatorLeaveStatus(
    collegeCode,
    me,
    nextOnLeave,
    nextOnLeave ? Boolean(me.leave_approved) : false,
    computedUntil,
    nextOnLeave ? reason : ''
  );
  const updated = db.prepare('SELECT * FROM staff WHERE id = ?').get(me.id);
  return res.json({ staffMember: mapStaffPublic(updated) });
});

module.exports = router;
