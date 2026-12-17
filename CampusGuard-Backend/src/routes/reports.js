const express = require('express');
const { db, autoAssignUnassigned, isStaffAbsent, clearExpiredLeavesAndDelegations } = require('../db');
const { triage, analyzeDescription, campusOf, verifyEvidenceAuthenticity } = require('../constants');
const { mapReport, mapStaffPublic, mapEmergencyBroadcast } = require('../serializers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const pushNotif = (collegeCode, type, title, body, targetRole = 'all', targetId = null) => {
  const now = Date.now();
  const id = `N${now}_${Math.floor(Math.random() * 1000)}`;
  db.prepare(
    'INSERT INTO notifications (id, college_code, type, title, body, time, unread, target_role, target_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(id, collegeCode, type, title, body, now, targetRole, targetId);
};

router.post('/', authenticate, requireRole('student'), (req, res) => {
  const { mod, type, text, loc, anon, photo, audioData, mediaMeta, audioMeta } = req.body;
  const cleanText = String(text || '').trim();
  if (!mod || !type || cleanText.length < 8) {
    return res.status(400).json({ error: 'Category, issue type, and description (min 8 chars) are required' });
  }
  const stu = db.prepare('SELECT * FROM students WHERE sid = ?').get(req.auth.sid);
  if (!stu) return res.status(404).json({ error: 'Student not found' });

  const collegeCode = req.auth.collegeCode || stu.college_code || 'GFIT';
  const now = Date.now();
  const alphaLen = cleanText.replace(/[^a-zA-Z0-9]/g, '').length;
  if (/(.)\1{5,}/.test(cleanText) || alphaLen < 6) {
    return res.status(400).json({ error: 'Looks like repeated/gibberish characters. Please describe the real issue.' });
  }
  const recentFive = db
    .prepare('SELECT id, text, time FROM reports WHERE sid = ? AND time >= ?')
    .all(stu.sid, now - 5 * 60 * 1000);
  if (recentFive.length >= 3) {
    return res.status(429).json({ error: 'Too many reports submitted in 5 minutes. Please wait before submitting another.' });
  }
  const dupRecent = db
    .prepare('SELECT id, text FROM reports WHERE sid = ? AND time >= ?')
    .all(stu.sid, now - 10 * 60 * 1000)
    .some((x) => String(x.text || '').trim().toLowerCase() === cleanText.toLowerCase());
  if (dupRecent) {
    return res.status(400).json({ error: 'Duplicate report already submitted recently.' });
  }

  const count = db.prepare('SELECT COUNT(*) as c FROM reports').get().c;
  const id = `R${1001 + count}`;
  const tr = triage(mod, type, cleanText);
  const descAnalysis = analyzeDescription(mod, type, cleanText);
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

  const existingPhashes = db
    .prepare("SELECT id, media_phash as phash FROM reports WHERE college_code = ? AND media_phash != ''")
    .all(collegeCode);
  const colRow = db.prepare('SELECT geofence_polygon, block_coords_json, wifi_bssids_json FROM colleges WHERE code = ?').get(collegeCode);
  const collegeGeo = colRow
    ? {
        geofence_polygon: JSON.parse(colRow.geofence_polygon || '[]'),
        block_coords_json: JSON.parse(colRow.block_coords_json || '{}'),
        wifi_bssids_json: JSON.parse(colRow.wifi_bssids_json || '{}'),
      }
    : null;

  const aiVerify = verifyEvidenceAuthenticity({
    mod,
    type,
    text,
    photo,
    audioData,
    mediaMeta,
    audioMeta,
    clusterCount,
    collegeGeo,
    existingPhashes,
    reportedLoc: location,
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

  const isAutoSpam = (stu.spam_strikes || 0) >= 3 && !aiVerify.isCriticalEmergency;
  const mediaPhash = String(mediaMeta?.mediaPhash || '').trim().toLowerCase();
  db.prepare(
    `INSERT INTO reports (id, college_code, mod, type, text, loc, status, time, anon, by_name, sid, mobile, photo, audio_data, audio_meta_json, media_phash, description_analysis_json, forensics_json, assigned_to, assigned_ids_json, man, is_spam, spam_reason, escalated, p, tag, lang, media_meta_json, cluster_count, ai_verify_json, broadcast_status, log_json, chat_json)
     VALUES (?, ?, ?, ?, ?, ?, 'Received', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]')`
  ).run(
    id,
    collegeCode,
    mod,
    type,
    cleanText,
    location,
    now,
    mod === 'women' ? (anon ? 1 : 0) : 0,
    stu.name,
    stu.sid,
    stu.mobile,
    photo || null,
    audioData || null,
    audioMeta ? JSON.stringify(audioMeta) : null,
    mediaPhash,
    JSON.stringify(descAnalysis),
    JSON.stringify(aiVerify.forensics || {}),
    isAutoSpam ? 1 : 0,
    isAutoSpam ? 'Student flagged with >= 3 spam strikes' : null,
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

    pushNotif(
      collegeCode,
      'Emergency Broadcast',
      `🚨 Campus Alert: ${type} at ${location}`,
      `AI Evidence Verified (${aiVerify.confidence}% real, not AI-generated). ${clusterCount} report(s). Please follow safety instructions.`,
      'all',
      null
    );
  }
  const assignedIds = row.assigned_ids_json ? JSON.parse(row.assigned_ids_json) : row.assigned_to ? [row.assigned_to] : [];
  pushNotif(
    collegeCode,
    'Report Update',
    `Report ${id} Received`,
    `${type} at ${campusOf(location)} — ${location} assigned to ${staffRow ? staffRow.n : 'Administration'}.`,
    'student',
    stu.sid
  );
  for (const cid of assignedIds) {
    pushNotif(collegeCode, 'New Assigned Report', `New ${finalPriority} Case: ${id}`, `${type} at ${location}: ${cleanText.slice(0, 70)}`, 'coordinator', cid);
  }
  pushNotif(
    collegeCode,
    'New Campus Report',
    `${finalPriority} Report ${id}`,
    `${type} at ${location} assigned to ${assignedIds.join(', ') || 'wing queue'}.`,
    'admin',
    'admin'
  );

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
  pushNotif(collegeCode, 'Report Update', `Report ${row.id} Acknowledged`, `Coordinator acknowledged your ${row.type} report and moved it to In review.`, 'student', row.sid);
  pushNotif(collegeCode, 'Coordinator Ack', `Case ${row.id} Acknowledged`, `${actor} started reviewing ${row.type} at ${row.loc}.`, 'admin', 'admin');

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
  pushNotif(collegeCode, 'Report Update', `Report ${row.id} ${nextStatus}`, text, 'student', row.sid);
  pushNotif(collegeCode, 'Progress Update', `${row.id} → ${nextStatus}`, text.slice(0, 90), 'admin', 'admin');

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
  if (!row.anon) return res.status(403).json({ error: 'In-app chat is enabled only for anonymous reports.' });
  if (row.status === 'Resolved') {
    return res.status(403).json({ error: 'This report is solved. Chat is read-only in history.' });
  }
  if (!['student', 'coordinator'].includes(req.auth.role)) {
    return res.status(403).json({ error: 'Only the anonymous student and assigned coordinators may message here.' });
  }

  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Message text required' });

  const chat = JSON.parse(row.chat_json || '[]');
  const col = row.college_code || req.auth.collegeCode || 'GFIT';
  const ids = row.assigned_ids_json ? JSON.parse(row.assigned_ids_json) : row.assigned_to ? [row.assigned_to] : [];
  let senderName = 'Anonymous';
  if (req.auth.role === 'coordinator') {
    const stf = req.auth.staffId ? db.prepare('SELECT n FROM staff WHERE id = ?').get(req.auth.staffId) : null;
    senderName = stf?.n || 'Coordinator';
  }
  const msgEntry = {
    f: senderName,
    senderName,
    senderRole: req.auth.role,
    senderId: req.auth.role === 'student' ? 'anonymous' : req.auth.staffId || 'coordinator',
    t: text,
    time: Date.now(),
  };
  chat.push(msgEntry);
  db.prepare('UPDATE reports SET chat_json = ? WHERE id = ?').run(JSON.stringify(chat), row.id);

  if (req.auth.role === 'student') {
    for (const cid of ids) {
      pushNotif(col, 'Anonymous Chat', `💬 Anonymous · ${row.id}`, text.slice(0, 90), 'coordinator', cid);
    }
  } else {
    pushNotif(col, 'Anonymous Chat', `💬 ${senderName} · ${row.id}`, text.slice(0, 90), 'student', row.sid);
    for (const cid of ids) {
      if (cid !== req.auth.staffId) {
        pushNotif(col, 'Anonymous Chat', `💬 ${senderName} · ${row.id}`, text.slice(0, 90), 'coordinator', cid);
      }
    }
  }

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

  const { status, assignedTo, assignedIds } = req.body;
  if (status && ['Received', 'In review', 'Resolved'].includes(status)) {
    db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, row.id);
    pushNotif(collegeCode, 'Report Status', `Report ${row.id} → ${status}`, `Administration updated status to ${status}.`, 'student', row.sid);
  }
  const nextIds = Array.isArray(assignedIds)
    ? Array.from(new Set(assignedIds.filter((x) => x && x !== 'none')))
    : assignedTo !== undefined
      ? assignedTo && assignedTo !== 'none'
        ? [assignedTo]
        : []
      : null;
  if (nextIds !== null) {
    const primary = nextIds[0] || 'none';
    db.prepare('UPDATE reports SET assigned_to = ?, assigned_ids_json = ?, man = 1 WHERE id = ?').run(
      primary,
      JSON.stringify(nextIds),
      row.id
    );
    for (const cid of nextIds) {
      db.prepare('INSERT INTO dispatch_notes (college_code, id, to_staff, time, txt) VALUES (?, ?, ?, ?, ?)').run(
        collegeCode,
        row.id,
        cid,
        Date.now(),
        `${row.type} at ${row.loc} (${campusOf(row.loc)}): ${row.text.slice(0, 80)} · Priority: ${row.p}`
      );
      pushNotif(collegeCode, 'Case Assigned', `Assigned Case ${row.id}`, `${row.type} at ${row.loc} assigned to you.`, 'coordinator', cid);
    }
  }
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/mark-spam', authenticate, requireRole('coordinator', 'admin'), (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Report not found' });

  const isSpam = req.body.isSpam !== undefined ? Boolean(req.body.isSpam) : !Boolean(row.is_spam);
  const reason = isSpam ? String(req.body.reason || 'Marked as spam by reviewer').trim() : null;
  const log = JSON.parse(row.log_json || '[]');
  log.push({
    by: req.auth.staffId || 'admin',
    t: isSpam ? `Marked as spam: ${reason}` : 'Restored from spam filter.',
    time: Date.now(),
    st: row.status,
  });
  db.prepare('UPDATE reports SET is_spam = ?, spam_reason = ?, log_json = ? WHERE id = ?').run(
    isSpam ? 1 : 0,
    reason,
    JSON.stringify(log),
    row.id
  );
  if (isSpam && row.sid && row.sid !== 'Hidden') {
    db.prepare('UPDATE students SET spam_strikes = spam_strikes + 1 WHERE sid = ?').run(row.sid);
    pushNotif(collegeCode, 'Spam Warning', `Report ${row.id} Flagged as Spam`, reason || 'Please submit genuine campus issues only.', 'student', row.sid);
  }
  pushNotif(collegeCode, 'Spam Filter', `Report ${row.id} ${isSpam ? 'Marked Spam' : 'Restored'}`, reason || 'Updated spam flag.', 'admin', 'admin');
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, false) });
});

router.post('/:id/request-reassign', authenticate, requireRole('student'), (req, res) => {
  const collegeCode = (req.auth.collegeCode || 'GFIT').toUpperCase();
  clearExpiredLeavesAndDelegations(collegeCode);
  const row = db.prepare('SELECT * FROM reports WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Report not found' });
  const now = Date.now();
  const staffRows = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(collegeCode);
  const activeWing = staffRows.filter((s) => s.m === row.mod && !isStaffAbsent(s, now));
  const log = JSON.parse(row.log_json || '[]');
  if (activeWing.length > 0) {
    const openRows = db.prepare("SELECT assigned_to, COUNT(*) as c FROM reports WHERE college_code = ? AND status != 'Resolved' GROUP BY assigned_to").all(collegeCode);
    const loadMap = Object.fromEntries(openRows.map((x) => [x.assigned_to, x.c]));
    activeWing.sort((a, b) => (loadMap[a.id] || 0) - (loadMap[b.id] || 0));
    const nextCoord = activeWing[0];
    log.push({
      by: nextCoord.id,
      t: `Urgent reassignment requested — assigned to ${nextCoord.n} because previous coordinator was on leave.`,
      time: now,
      st: 'In review',
    });
    const nextStatus = row.status === 'Received' ? 'In review' : row.status;
    db.prepare(
      'UPDATE reports SET assigned_to = ?, assigned_ids_json = ?, paused_on_leave = 0, urgent_reassign_requested = 1, status = ?, log_json = ? WHERE id = ?'
    ).run(nextCoord.id, JSON.stringify([nextCoord.id]), nextStatus, JSON.stringify(log), row.id);
    const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
    return res.json({ report: mapReport(updated, true), reassignedTo: mapStaffPublic(nextCoord) });
  }
  log.push({
    by: 'system',
    t: 'Student requested urgent coordinator reassignment — forwarded to Administration.',
    time: now,
    st: row.status,
  });
  db.prepare('UPDATE reports SET urgent_reassign_requested = 1, log_json = ? WHERE id = ?').run(JSON.stringify(log), row.id);
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id);
  return res.json({ report: mapReport(updated, true), reassignedTo: null });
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
