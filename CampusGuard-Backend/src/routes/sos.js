const express = require('express');
const { db } = require('../db');
const { mapSos } = require('../serializers');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, (req, res) => {
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  const collegeCode = req.auth.collegeCode || stu?.college_code || 'GFIT';
  const name = req.body.name || stu?.name || 'Student';
  const sid = stu?.sid || req.auth.sid || 'STUDENT';
  const mobile = stu?.mobile || req.auth.mobile || '';
  const lat = Number(req.body.lat) || 17.3457;
  const lng = Number(req.body.lng) || 78.7214;
  const prefix = req.body.prefix || 'S';

  let targets = req.body.targets;
  if (!Array.isArray(targets) || !targets.length) {
    targets = db
      .prepare('SELECT name FROM trusted_contacts WHERE student_sid = ?')
      .all(sid)
      .map((x) => x.name);
  }
  if (!targets.length) targets = ['Campus Security'];

  const now = Date.now();
  const id = `${prefix}${now % 100000}`;

  db.prepare(
    `INSERT INTO sos_alerts (id, college_code, time, upd, name, sid, mobile, lat, lng, to_json, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
  ).run(id, collegeCode, now, now, name, sid, mobile, lat, lng, JSON.stringify(targets));

  db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    collegeCode,
    'Safety Alert',
    `SOS Alert Triggered (${id})`,
    `${name} triggered an emergency alert at (${lat.toFixed(4)}, ${lng.toFixed(4)}). Notified: ${targets.join(', ')}.`,
    now
  );

  const row = db.prepare('SELECT * FROM sos_alerts WHERE id = ?').get(id);
  return res.status(201).json({ sos: mapSos(row) });
});

router.patch('/:id/location', authenticate, (req, res) => {
  const lat = Number(req.body.lat);
  const lng = Number(req.body.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return res.status(400).json({ error: 'Valid lat and lng required' });
  }
  db.prepare('UPDATE sos_alerts SET lat = ?, lng = ?, upd = ? WHERE id = ?').run(lat, lng, Date.now(), req.params.id);
  const row = db.prepare('SELECT * FROM sos_alerts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'SOS alert not found' });
  return res.json({ sos: mapSos(row) });
});

router.post('/:id/resolve', authenticate, (req, res) => {
  const row = db.prepare('SELECT * FROM sos_alerts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'SOS alert not found' });
  db.prepare("UPDATE sos_alerts SET status = 'Handled', upd = ? WHERE id = ?").run(Date.now(), row.id);
  const updated = db.prepare('SELECT * FROM sos_alerts WHERE id = ?').get(row.id);
  return res.json({ sos: mapSos(updated) });
});

module.exports = router;
