const express = require('express');
const { db } = require('../db');
const { mapRidePool } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const rows = db
    .prepare('SELECT * FROM ride_pools WHERE college_code = ? ORDER BY created_at DESC LIMIT 60')
    .all(collegeCode);
  return res.json({ ridePools: rows.map(mapRidePool) });
});

router.post('/', authenticate, requireRole('student'), (req, res) => {
  const { mode, fromLoc, toLoc, departureTime, seatsTotal, vehicleInfo, notes } = req.body;
  if (!fromLoc || !toLoc || !departureTime) {
    return res.status(400).json({ error: 'From location, destination, and departure time are required' });
  }
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!stu) return res.status(404).json({ error: 'Student not found' });

  const collegeCode = req.auth.collegeCode || stu.college_code || 'GFIT';
  const rideMode = mode === 'Bike' ? 'Bike' : 'Car';
  const seats = Math.max(1, Math.min(6, parseInt(seatsTotal, 10) || (rideMode === 'Bike' ? 1 : 3)));
  const now = Date.now();
  const id = `RP${now % 100000}`;

  db.prepare(
    `INSERT INTO ride_pools (id, college_code, student_sid, driver_name, driver_mobile, mode, from_loc, to_loc, departure_time, seats_total, seats_left, vehicle_info, notes, status, passengers_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', '[]', ?)`
  ).run(
    id,
    collegeCode,
    stu.sid,
    stu.name,
    stu.mobile,
    rideMode,
    String(fromLoc).trim(),
    String(toLoc).trim(),
    String(departureTime).trim(),
    seats,
    seats,
    String(vehicleInfo || '').trim(),
    String(notes || '').trim(),
    now
  );

  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ?').get(id);
  return res.status(201).json({ ride: mapRidePool(row) });
});

router.post('/:id/join', authenticate, requireRole('student'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Ride not found' });
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!stu) return res.status(404).json({ error: 'Student not found' });
  if (row.student_sid === stu.sid) {
    return res.status(400).json({ error: 'You are the host of this ride' });
  }

  const passengers = JSON.parse(row.passengers_json || '[]');
  if (passengers.some((p) => p.sid === stu.sid)) {
    return res.status(400).json({ error: 'You already booked a seat on this ride' });
  }
  if (row.seats_left <= 0) {
    return res.status(400).json({ error: 'This ride is already full' });
  }

  passengers.push({ sid: stu.sid, name: stu.name, mobile: stu.mobile });
  const nextLeft = row.seats_left - 1;
  const nextStatus = nextLeft <= 0 ? 'Full' : 'Open';
  db.prepare('UPDATE ride_pools SET seats_left = ?, status = ?, passengers_json = ? WHERE id = ?').run(
    nextLeft,
    nextStatus,
    JSON.stringify(passengers),
    row.id
  );

  const now = Date.now();
  db.prepare(
    'INSERT INTO notifications (id, college_code, type, title, body, time, unread, target_role, target_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(
    `N${now}`,
    collegeCode,
    'Green Commute',
    `Seat Booked (${row.mode} Pool)`,
    `${stu.name} joined ${row.driver_name}'s ${row.mode.toLowerCase()} pool (${row.from_loc} → ${row.to_loc}).`,
    now,
    'student',
    row.student_sid
  );

  const updated = db.prepare('SELECT * FROM ride_pools WHERE id = ?').get(row.id);
  return res.json({ ride: mapRidePool(updated) });
});

router.post('/:id/complete', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Ride not found' });
  if (req.auth.role === 'student' && row.student_sid !== req.auth.sid) {
    return res.status(403).json({ error: 'Only the ride host can mark this ride completed' });
  }
  db.prepare("UPDATE ride_pools SET status = 'Completed' WHERE id = ?").run(row.id);
  const updated = db.prepare('SELECT * FROM ride_pools WHERE id = ?').get(row.id);
  return res.json({ ride: mapRidePool(updated) });
});

router.post('/:id/flag-spam', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Ride not found' });
  const nextCount = (row.spam_reports || 0) + 1;
  db.prepare('UPDATE ride_pools SET spam_reports = ? WHERE id = ?').run(nextCount, row.id);
  const now = Date.now();
  db.prepare(
    'INSERT INTO notifications (id, college_code, type, title, body, time, unread, target_role, target_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(
    `NF_RP_${now}`,
    collegeCode,
    'Spam Flag',
    `Ride ${row.id} Flagged`,
    `${row.mode} ride (${row.from_loc} → ${row.to_loc}) flagged ${nextCount} time(s).`,
    now,
    'admin',
    'admin'
  );
  const updated = db.prepare('SELECT * FROM ride_pools WHERE id = ?').get(row.id);
  return res.json({ ride: mapRidePool(updated) });
});

router.post('/:id/leave', authenticate, requireRole('student'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Ride not found' });

  const passengers = JSON.parse(row.passengers_json || '[]');
  const nextPassengers = passengers.filter((p) => p.sid !== req.auth.sid);
  if (nextPassengers.length === passengers.length) {
    return res.status(400).json({ error: 'You are not a passenger on this ride' });
  }
  const nextLeft = Math.min(row.seats_total, row.seats_left + 1);
  db.prepare("UPDATE ride_pools SET seats_left = ?, status = 'Open', passengers_json = ? WHERE id = ?").run(
    nextLeft,
    JSON.stringify(nextPassengers),
    row.id
  );
  const updated = db.prepare('SELECT * FROM ride_pools WHERE id = ?').get(row.id);
  return res.json({ ride: mapRidePool(updated) });
});

router.delete('/:id', authenticate, requireRole('student', 'admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM ride_pools WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Ride not found' });
  if (req.auth.role === 'student' && row.student_sid !== req.auth.sid) {
    return res.status(403).json({ error: 'Only the ride host can cancel this ride' });
  }
  db.prepare('DELETE FROM ride_pools WHERE id = ?').run(row.id);
  return res.json({ ok: true, id: row.id });
});

module.exports = router;
