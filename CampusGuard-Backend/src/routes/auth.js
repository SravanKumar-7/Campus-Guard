const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { db } = require('../db');
const { sha256 } = require('../constants');
const { mapStudent, mapStaffPublic, getBootstrapPayload } = require('../serializers');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/colleges', (req, res) => {
  const rows = db.prepare('SELECT code, name, city, enabled, services_json FROM colleges ORDER BY code ASC').all();
  return res.json({
    colleges: rows.map((r) => ({
      code: r.code,
      name: r.name,
      city: r.city || '',
      enabled: Boolean(r.enabled),
      services: JSON.parse(r.services_json || '{"student":true,"coordinator":true,"admin":true}'),
    })),
  });
});

router.post('/student/send-otp', (req, res) => {
  const code = String(req.body.collegeCode || '').trim().toUpperCase();
  const mobile = String(req.body.mobile || '').trim();
  const sid = String(req.body.sid || '').trim().toUpperCase();

  const college = db.prepare('SELECT * FROM colleges WHERE code = ?').get(code);
  if (!college) return res.status(404).json({ error: 'College code not found' });
  const services = JSON.parse(college.services_json || '{}');
  if (!college.enabled || services.student === false) {
    return res.status(403).json({ error: `Student login service is not enabled yet for ${college.name}` });
  }
  if (!/^\d{10}$/.test(mobile)) return res.status(400).json({ error: 'Enter your 10-digit mobile number' });

  const student = db
    .prepare('SELECT * FROM students WHERE mobile = ? AND UPPER(sid) = ? AND UPPER(college_code) = ?')
    .get(mobile, sid, code);
  if (!student) return res.status(404).json({ error: `No student found for ${college.name} with these details` });

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const expiresAt = Date.now() + 10 * 60 * 1000;
  db.prepare('INSERT INTO otp_codes (mobile, sid, code, expires_at, used) VALUES (?, ?, ?, ?, 0)').run(
    mobile,
    student.sid,
    otp,
    expiresAt
  );

  return res.json({
    ok: true,
    message: 'OTP sent to your registered mobile number',
    ...(config.otpDebugEcho ? { debugOtp: otp } : {}),
  });
});

router.post('/student/verify-otp', (req, res) => {
  const collegeCode = String(req.body.collegeCode || '').trim().toUpperCase();
  const mobile = String(req.body.mobile || '').trim();
  const sid = String(req.body.sid || '').trim().toUpperCase();
  const otp = String(req.body.otp || '').trim();

  const student = db
    .prepare('SELECT * FROM students WHERE mobile = ? AND UPPER(sid) = ? AND UPPER(college_code) = ?')
    .get(mobile, sid, collegeCode || '');
  if (!student) return res.status(404).json({ error: 'Student account not found for this college' });

  const latestOtp = db
    .prepare('SELECT * FROM otp_codes WHERE mobile = ? AND sid = ? AND used = 0 ORDER BY id DESC LIMIT 1')
    .get(mobile, student.sid);

  const matchesGeneratedOtp = latestOtp && latestOtp.code === otp && latestOtp.expires_at >= Date.now();
  const matchesLegacyPin = sha256(`s|${student.mobile}|${otp}`) === student.pin_hash;
  const matchesDemoOtp = config.otpDebugEcho && otp === '1234';

  if (!matchesGeneratedOtp && !matchesLegacyPin && !matchesDemoOtp) {
    return res.status(401).json({ error: 'Incorrect OTP. Please try again' });
  }

  if (latestOtp) {
    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(latestOtp.id);
  }

  const activeCollegeCode = collegeCode || student.college_code;
  const authPayload = { role: 'student', sid: student.sid, mobile: student.mobile, collegeCode: activeCollegeCode };
  const token = jwt.sign(authPayload, config.jwtSecret, { expiresIn: '30d' });
  return res.json({
    token,
    user: mapStudent(student),
    bootstrap: getBootstrapPayload(authPayload),
  });
});

router.post('/student/register', (req, res) => {
  const code = String(req.body.collegeCode || '').trim().toUpperCase();
  const name = String(req.body.name || '').trim();
  const mobile = String(req.body.mobile || '').trim();
  const sid = String(req.body.sid || '').trim().toUpperCase();
  const department = String(req.body.department || 'Computer Science and Engineering').trim();
  const year = String(req.body.year || '1st Year').trim();

  const college = db.prepare('SELECT * FROM colleges WHERE code = ?').get(code);
  if (!college) return res.status(404).json({ error: 'College code not found' });
  if (!name || !/^\d{10}$/.test(mobile) || !sid) {
    return res.status(400).json({ error: 'Valid name, 10-digit mobile number, and College ID are required' });
  }
  const existing = db.prepare('SELECT sid FROM students WHERE UPPER(sid) = ? OR mobile = ?').get(sid, mobile);
  if (existing) return res.status(409).json({ error: 'Student ID or mobile number already registered' });

  const defaultPinHash = sha256(`s|${mobile}|1234`);
  db.prepare(
    'INSERT INTO students (sid, name, mobile, college_code, college_name, department, year, pin_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(sid, name, mobile, college.code, college.name, department, year, defaultPinHash, Date.now());

  return res.status(201).json({ ok: true, sid, mobile });
});

router.post('/coordinator/login', (req, res) => {
  const code = String(req.body.collegeCode || '').trim().toUpperCase();
  const cid = String(req.body.cid || '').trim().toUpperCase();
  const password = String(req.body.password || '');

  const college = db.prepare('SELECT * FROM colleges WHERE code = ?').get(code);
  if (!college) return res.status(404).json({ error: 'College code not found' });
  const services = JSON.parse(college.services_json || '{}');
  if (!college.enabled || services.coordinator === false) {
    return res.status(403).json({ error: `Coordinator login service is not enabled yet for ${college.name}` });
  }

  const staff = db
    .prepare('SELECT * FROM staff WHERE UPPER(cid) = ? AND UPPER(college_code) = ?')
    .get(cid, code);
  if (!staff || sha256(`k|${staff.cid}|${password}`) !== staff.pwh) {
    return res.status(401).json({ error: 'Invalid Coordinator ID or password for this college' });
  }

  const authPayload = { role: 'coordinator', staffId: staff.id, cid: staff.cid, collegeCode: college.code };
  const token = jwt.sign(authPayload, config.jwtSecret, { expiresIn: '30d' });
  return res.json({
    token,
    user: mapStaffPublic(staff),
    bootstrap: getBootstrapPayload(authPayload),
  });
});

router.post('/admin/login', (req, res) => {
  const code = String(req.body.collegeCode || '').trim().toUpperCase();
  const password = String(req.body.password || '');

  const college = db.prepare('SELECT * FROM colleges WHERE code = ?').get(code);
  if (!college) return res.status(401).json({ error: 'Invalid college code or password' });
  const services = JSON.parse(college.services_json || '{}');
  if (!college.enabled || services.admin === false) {
    return res.status(403).json({ error: `Admin login service is not enabled yet for ${college.name}` });
  }
  if (sha256(`a|${college.code}|${password}`) !== college.admin_hash) {
    return res.status(401).json({ error: 'Invalid college code or password' });
  }

  const authPayload = { role: 'admin', collegeCode: college.code };
  const token = jwt.sign(authPayload, config.jwtSecret, { expiresIn: '30d' });
  return res.json({
    token,
    bootstrap: getBootstrapPayload(authPayload),
  });
});

router.get('/me', authenticate, (req, res) => {
  return res.json(getBootstrapPayload(req.auth));
});

module.exports = router;
