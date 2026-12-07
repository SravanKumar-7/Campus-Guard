const express = require('express');
const { db, autoAssignUnassigned } = require('../db');
const { triage, campusOf, verifyEvidenceAuthenticity } = require('../constants');
const { mapReport, mapStaffPublic, mapEmergencyBroadcast } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, requireRole('student'), (req, res) => {
  const { mod, type, text, loc, anon, photo, mediaMeta } = req.body;
  if (!mod || !type || !text || String(text).trim().length < 8) {
    return res.status(400).json({ error: 'Category, issue type, and description (min 8 chars) are required' });
  }
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!stu) return res.status(404).json({ error: 'Student not found' });

  const collegeCode = req.auth.collegeCode || stu.college_code || 'GFIT';
  const count = db.prepare('SELECT COUNT(*) as c FROM reports').get().c;
  const id = `R${1001 + count}`;
  const tr = triage(mod, type, text);
  const now = Date.now();
  const location = loc || 'Hostel A';

  // Detect recent corroborating reports at the same block/location in this college (within 2 hours)
  const twoHoursAgo = now - 2 * 60 * 60 * 1000;
  const recentSameLoc = db
    .prepare("SELECT * FROM reports WHERE college_code = ? AND loc = ? AND status != 'Resolved' AND time >= ?")
    .all(collegeCode, location, twoHoursAgo);
  const matchingCluster = recentSameLoc.filter(
    (r) =>
      r.mod === mod ||
      r.type === type ||
      (/fire|smoke|accident|spark|blast/i.test(`${r.type} ${r.text}`) &&
        /fire|smoke|accident|spark|blast/i.test(`${type} ${text}`))
  );
  const clusterCount = matchingCluster.length + 1;

  const aiVerify = verifyEvidenceAuthenticity({
    mod,
    type,
    text,
    photo,
    mediaMeta,
    clusterCount,
  });

  const finalPriority =
    clusterCount >= 2 || aiVerify.isCriticalEmergency || aiVerify.autoBroadcast ? 'High' : tr.p;
  const escalated = clusterCount >= 2 || aiVerify.autoBroadcast ? 1 : 0;

  let broadcastStatus = 'NONE';
  if (aiVerify.autoBroadcast) {
    broadcastStatus = 'AUTO_AI_BROADCAST';
  } else if (aiVerify.isCriticalEmergency || finalPriority === 'High' || clusterCount >= 2 || aiVerify.status === 'SUSPECTED_AI_FAKE') {
    broadcastStatus = 'PENDING_ADMIN';
  }

  db.prepare(
    `INSERT INTO reports (id, college_code, mod, type, text, loc, status, time, anon, by_name, sid, mobile, photo, assigned_to, man, escalated, p, tag, lang, media_meta_json, cluster_count, ai_verify_json, broadcast_status, log_json, chat_json)
     VALUES (?, ?, ?, ?, ?, ?, 'Received', ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]')`
  ).run(
    id,
    collegeCode,
    mod,
    type,
    String(text).trim(),
    location,
    now,
    anon ? 1 : 0,
    stu.name,
    stu.sid,
    stu.mobile,
    photo || null,
    escalated,
    finalPriority,
    tr.tag,
    tr.lang,
    mediaMeta ? JSON.stringify(mediaMeta) : null,
    clusterCount,
    JSON.stringify(aiVerify),
    broadcastStatus
  );

  // Update cluster count and high priority on corroborating open reports
  for (const prev of matchingCluster) {
    db.prepare('UPDATE reports SET cluster_count = ?, p = ?, escalated = 1 WHERE id = ?').run(
      clusterCount,
      'High',
      prev.id
    );
  }

  autoAssignUnassigned(true, collegeCode);

  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  const staffRow = row.assigned_to ? db.prepare('SELECT * FROM staff WHERE id = ?').get(row.assigned_to) : null;
  const openCount = staffRow
    ? db.prepare("SELECT COUNT(*) as c FROM reports WHERE assigned_to = ? AND status != 'Resolved'").get(staffRow.id).c
    : 0;

  let emergencyBroadcast = null;
  if (broadcastStatus === 'AUTO_AI_BROADCAST') {
    const existingActive = db
      .prepare("SELECT * FROM emergency_broadcasts WHERE college_code = ? AND loc = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1")
      .get(collegeCode, location);

    if (existingActive) {
      db.prepare(
        'UPDATE emergency_broadcasts SET report_count = ?, ai_verified = 1, ai_confidence = ?, ai_reason = ?, media_url = COALESCE(?, media_url) WHERE id = ?'
      ).run(clusterCount, aiVerify.confidence, aiVerify.reason, photo || null, existingActive.id);
      emergencyBroadcast = mapEmergencyBroadcast(
        db.prepare('SELECT * FROM emergency_broadcasts WHERE id = ?').get(existingActive.id)
      );
    } else {
      const bid = `EB${now % 100000}`;
      db.prepare(
        `INSERT INTO emergency_broadcasts (id, college_code, report_id, title, description, loc, campus, wing, severity, report_count, ai_verified, ai_confidence, ai_reason, verified_by, media_url, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'High', ?, 1, ?, ?, 'AI_EVIDENCE_ENGINE', ?, 'ACTIVE', ?)`
      ).run(
        bid,
        collegeCode,
        id,
        `${type} at ${location}`,
        String(text).trim(),
        location,
        campusOf(location),
        mod,
        clusterCount,
        aiVerify.confidence,
        aiVerify.reason,
        photo || null,
        now
      );
      emergencyBroadcast = mapEmergencyBroadcast(
        db.prepare('SELECT * FROM emergency_broadcasts WHERE id = ?').get(bid)
      );
    }

    db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
      `N${now + 1}`,
      collegeCode,
      'Emergency Broadcast',
      `🚨 Campus Alert: ${type} at ${location}`,
      `AI Evidence Verified (${aiVerify.confidence}% real, not AI-generated). ${clusterCount} report(s). Please follow safety instructions.`,
      now
    );
  } else {
    db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
      `N${now}`,
      collegeCode,
      'Report Update',
      `Report ${id} Received`,
      `${type} at ${campusOf(location)} — ${location} assigned to ${staffRow ? staffRow.n : 'Administration'}.`,
      now
    );
  }

  return res.status(201).json({
    report: mapReport(row, true),
    assignedCoordinator: staffRow ? mapStaffPublic(staffRow) : null,
    coordinatorOpenCount: openCount,
    emergencyBroadcast,
  });
});

router.post('/:id/ack', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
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
  db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    collegeCode,
    'Report Update',
    `Report ${row.id} Acknowledged`,
    `Coordinator acknowledged your ${row.type} report and moved it to In review.`,
    now
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/update', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const text = String(req.body.text || '').trim();
  const resolve = Boolean(req.body.resolve);
  if (text.length < 4) return res.status(400).json({ error: 'Please enter a brief update or resolution note first' });

  const nextStatus = resolve ? 'Resolved' : 'In review';
  const log = JSON.parse(row.log_json || '[]');
  const now = Date.now();
  log.push({ by: req.auth.staffId || 'admin', t: text, time: now, st: nextStatus });

  db.prepare('UPDATE reports SET status = ?, log_json = ? WHERE id = ?').run(nextStatus, JSON.stringify(log), row.id);
  db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    collegeCode,
    'Report Update',
    `Report ${row.id} ${nextStatus}`,
    text,
    now
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/escalate', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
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
  db.prepare('INSERT INTO dispatch_notes (college_code, id, to_staff, time, txt) VALUES (?, ?, ?, ?, ?)').run(
    collegeCode,
    row.id,
    row.assigned_to || `${collegeCode.slice(0, 2)}-H1`,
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
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const { status, assignedTo } = req.body;
  if (status && ['Received', 'In review', 'Resolved'].includes(status)) {
    db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, row.id);
  }
  if (assignedTo !== undefined) {
    const val = assignedTo || 'none';
    db.prepare('UPDATE reports SET assigned_to = ?, man = 1 WHERE id = ?').run(val, row.id);
    if (assignedTo) {
      db.prepare('INSERT INTO dispatch_notes (college_code, id, to_staff, time, txt) VALUES (?, ?, ?, ?, ?)').run(
        collegeCode,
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

router.post('/:id/approve-broadcast', authenticate, requireRole('admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const now = Date.now();
  const aiVerify = row.ai_verify_json ? JSON.parse(row.ai_verify_json) : null;
  db.prepare("UPDATE reports SET broadcast_status = 'ADMIN_APPROVED', p = 'High', escalated = 1 WHERE id = ?").run(row.id);

  const bid = `EB${now % 100000}`;
  db.prepare(
    `INSERT INTO emergency_broadcasts (id, college_code, report_id, title, description, loc, campus, wing, severity, report_count, ai_verified, ai_confidence, ai_reason, verified_by, media_url, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'High', ?, ?, ?, ?, 'ADMIN_APPROVED', ?, 'ACTIVE', ?)`
  ).run(
    bid,
    collegeCode,
    row.id,
    `${row.type} at ${row.loc}`,
    row.text,
    row.loc,
    campusOf(row.loc),
    row.mod,
    row.cluster_count || 1,
    aiVerify?.isReal ? 1 : 0,
    aiVerify?.confidence || 90,
    aiVerify?.reason || 'Verified and approved by Campus Administration.',
    row.photo || null,
    now
  );

  db.prepare('INSERT INTO notifications (id, college_code, type, title, body, time, unread) VALUES (?, ?, ?, ?, ?, ?, 1)').run(
    `N${now}`,
    collegeCode,
    'Emergency Broadcast',
    `🚨 Admin Alert: ${row.type} at ${row.loc}`,
    `Verified by Administration. Please stay clear of ${row.loc} (${campusOf(row.loc)}) and follow coordinator instructions.`,
    now
  );

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  const broadcast = db.prepare('SELECT * FROM emergency_broadcasts WHERE id = ?').get(bid);
  return res.json({
    report: mapReport(updated, false),
    emergencyBroadcast: mapEmergencyBroadcast(broadcast),
  });
});

router.post('/:id/reject-broadcast', authenticate, requireRole('admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });
  db.prepare("UPDATE reports SET broadcast_status = 'DISMISSED' WHERE id = ?").run(row.id);
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/broadcasts/:bid/resolve', authenticate, requireRole('admin', 'coordinator'), (req, res) => {
  const row = db.prepare('SELECT * FROM emergency_broadcasts WHERE id = ?').get(req.params.bid);
  if (!row) return res.status(404).json({ error: 'Emergency broadcast not found' });
  db.prepare("UPDATE emergency_broadcasts SET status = 'RESOLVED' WHERE id = ?").run(row.id);
  const updated = db.prepare('SELECT * FROM emergency_broadcasts WHERE id = ?').get(row.id);
  return res.json({ emergencyBroadcast: mapEmergencyBroadcast(updated) });
});

module.exports = router;
