const { db, clearExpiredLeavesAndDelegations } = require('./db');
const { CAMPUSES, LOCS, COLLEGE_NAME } = require('./constants');

const mapStudent = (row) =>
  row
    ? {
        sid: row.sid,
        name: row.name,
        mobile: row.mobile,
        college: row.college_name,
        collegeCode: row.college_code,
        department: row.department,
        year: row.year,
        email: row.email || '',
        address: row.address || '',
        emergencyContact: row.emergency_contact || '',
        photo: row.photo || null,
        anonDefault: Boolean(row.anon_default),
        liveDefault: Boolean(row.live_default),
      }
    : null;

const mapStaffPublic = (row) => ({
  id: row.id,
  n: row.n,
  r: row.r,
  m: row.m,
  ph: row.ph,
  cid: row.cid,
  sos: Boolean(row.sos),
  onLeave: Boolean(row.on_leave),
  leaveApproved: Boolean(row.leave_approved),
  leaveUntil: row.leave_until ? Number(row.leave_until) : null,
  leaveReason: row.leave_reason || '',
});

const mapWing = (row) => ({
  key: row.key_name,
  n: row.n,
  s: row.s,
  ic: row.ic,
  c: row.c,
  to: row.route_to,
  types: JSON.parse(row.types_json),
  act: row.act,
});

const mapReport = (row, includePrivateReporter = true) => {
  const isAnon = Boolean(row.anon);
  return {
    id: row.id,
    mod: row.mod,
    type: row.type,
    text: row.text,
    loc: row.loc,
    status: row.status,
    time: row.time,
    anon: isAnon,
    by: isAnon && !includePrivateReporter ? 'Anonymous' : row.by_name,
    sid: isAnon && !includePrivateReporter ? 'Hidden' : row.sid,
    mobile: isAnon && !includePrivateReporter ? '' : row.mobile,
    photo: row.photo || null,
    to: row.assigned_to || 'none',
    assignedIds: (() => {
      const arr = row.assigned_ids_json ? JSON.parse(row.assigned_ids_json) : [];
      if (Array.isArray(arr) && arr.length) return arr;
      return row.assigned_to && row.assigned_to !== 'none' ? [row.assigned_to] : [];
    })(),
    man: Boolean(row.man),
    isSpam: Boolean(row.is_spam),
    spamReason: row.spam_reason || null,
    escalated: Boolean(row.escalated),
    p: row.p,
    tag: row.tag,
    lang: row.lang,
    rate: row.rate || null,
    mediaMeta: row.media_meta_json ? JSON.parse(row.media_meta_json) : null,
    mediaPhash: row.media_phash || '',
    audioData: row.audio_data || null,
    audioMeta: row.audio_meta_json ? JSON.parse(row.audio_meta_json) : null,
    descriptionAnalysis: row.description_analysis_json ? JSON.parse(row.description_analysis_json) : null,
    forensics: row.forensics_json ? JSON.parse(row.forensics_json) : null,
    clusterCount: row.cluster_count || 1,
    aiVerification: row.ai_verify_json ? JSON.parse(row.ai_verify_json) : null,
    broadcastStatus: row.broadcast_status || 'NONE',
    pausedOnLeave: Boolean(row.paused_on_leave),
    urgentReassignRequested: Boolean(row.urgent_reassign_requested),
    log: JSON.parse(row.log_json || '[]'),
    chat: JSON.parse(row.chat_json || '[]'),
  };
};

const mapRidePool = (row) => ({
  id: row.id,
  studentSid: row.student_sid,
  driverName: row.driver_name,
  driverMobile: row.driver_mobile,
  mode: row.mode,
  fromLoc: row.from_loc,
  toLoc: row.to_loc,
  departureTime: row.departure_time,
  seatsTotal: row.seats_total,
  seatsLeft: row.seats_left,
  vehicleInfo: row.vehicle_info || '',
  notes: row.notes || '',
  status: row.status,
  passengers: JSON.parse(row.passengers_json || '[]'),
  spamReports: row.spam_reports || 0,
  createdAt: row.created_at,
});

const mapQuestionPaper = (row) => ({
  id: row.id,
  title: row.title,
  subjectCode: row.subject_code,
  subjectName: row.subject_name,
  department: row.department,
  semester: row.semester,
  examYear: row.exam_year,
  examType: row.exam_type,
  docType: row.doc_type || 'PQP',
  fileName: row.file_name || `${row.subject_code || 'Doc'}.pdf`,
  mimeType: row.mime_type || 'application/pdf',
  fileSize: row.file_size || 0,
  fileUrl: row.file_url || null,
  fileData: row.file_data || null,
  uploadedBy: row.uploaded_by,
  uploaderSid: row.uploader_sid,
  summaryTopics: row.summary_topics || '',
  questions: JSON.parse(row.questions_json || '[]'),
  downloads: row.downloads || 0,
  spamReports: row.spam_reports || 0,
  createdAt: row.created_at,
});

const mapEmergencyBroadcast = (row) => ({
  id: row.id,
  reportId: row.report_id,
  title: row.title,
  description: row.description,
  loc: row.loc,
  campus: row.campus,
  wing: row.wing,
  severity: row.severity,
  reportCount: row.report_count || 1,
  aiVerified: Boolean(row.ai_verified),
  aiConfidence: row.ai_confidence || 0,
  aiReason: row.ai_reason || '',
  verifiedBy: row.verified_by,
  mediaUrl: row.media_url || null,
  status: row.status,
  createdAt: row.created_at,
});

const mapSos = (row) => ({
  id: row.id,
  time: row.time,
  upd: row.upd,
  name: row.name,
  sid: row.sid,
  mobile: row.mobile,
  lat: row.lat,
  lng: row.lng,
  to: JSON.parse(row.to_json || '[]'),
  status: row.status,
});

function getBootstrapPayload(auth) {
  const collegeCode = (auth.collegeCode || 'GFIT').toUpperCase();
  clearExpiredLeavesAndDelegations(collegeCode);
  const delRow = db.prepare('SELECT * FROM admin_delegations WHERE college_code = ?').get(collegeCode);
  const now = Date.now();
  const activeDelegation =
    delRow && Number(delRow.active) === 1 && (!delRow.expires_at || Number(delRow.expires_at) > now)
      ? {
          active: true,
          staffId: delRow.staff_id,
          staffName: delRow.staff_name || '',
          allowedFeatures: JSON.parse(delRow.allowed_features || '["overview","campus","reports","history","ops","smartlib"]'),
          expiresAt: Number(delRow.expires_at),
          createdAt: Number(delRow.created_at),
        }
      : null;
  const wingsRows = db.prepare('SELECT * FROM wings').all();
  const wings = Object.fromEntries(wingsRows.map((w) => [w.key_name, mapWing(w)]));
  const staffRows = db.prepare('SELECT * FROM staff WHERE college_code = ?').all(collegeCode);
  const staff = staffRows.map(mapStaffPublic);
  const notifs = db
    .prepare('SELECT * FROM notifications WHERE college_code = ? ORDER BY time DESC LIMIT 60')
    .all(collegeCode)
    .filter((n) => {
      const tr = n.target_role || 'all';
      if (tr === 'all') return true;
      if (auth.role === 'student') return tr === 'student' && (!n.target_id || n.target_id === auth.sid);
      if (auth.role === 'coordinator') return tr === 'coordinator' && (!n.target_id || n.target_id === auth.staffId);
      if (auth.role === 'admin') return tr === 'admin' || tr === 'coordinator';
      return true;
    })
    .slice(0, 40)
    .map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      time: n.time,
      unread: Boolean(n.unread),
      targetRole: n.target_role || 'all',
      targetId: n.target_id || null,
    }));
  const annRow = db
    .prepare('SELECT * FROM announcements WHERE college_code = ? ORDER BY id DESC LIMIT 1')
    .get(collegeCode);
  const ann = annRow ? { text: annRow.text, time: annRow.time } : null;
  const annDismissed = annRow ? Boolean(annRow.dismissed) : false;

  const allReportRows = db
    .prepare('SELECT * FROM reports WHERE college_code = ? ORDER BY time DESC')
    .all(collegeCode);
  const totalReportsCount = allReportRows.length;
  const resolvedReportsCount = allReportRows.filter((r) => r.status === 'Resolved').length;

  let reports = [];
  let sos = [];
  let contacts = [];
  let notes = [];
  let rules = {};
  let booking = null;
  let user = null;

  const collegeRow = db
    .prepare('SELECT code, name, city, enabled, services_json FROM colleges WHERE code = ?')
    .get(collegeCode);
  const activeCollege = collegeRow
    ? {
        code: collegeRow.code,
        name: collegeRow.name,
        city: collegeRow.city || '',
        enabled: Boolean(collegeRow.enabled),
        services: JSON.parse(collegeRow.services_json || '{"student":true,"coordinator":true,"admin":true}'),
      }
    : { code: 'GFIT', name: COLLEGE_NAME, city: 'Hyderabad, Telangana', enabled: true, services: { student: true, coordinator: true, admin: true } };

  const colleges = db
    .prepare('SELECT code, name, city, enabled, services_json FROM colleges ORDER BY code ASC')
    .all()
    .map((c) => ({
      code: c.code,
      name: c.name,
      city: c.city || '',
      enabled: Boolean(c.enabled),
      services: JSON.parse(c.services_json || '{"student":true,"coordinator":true,"admin":true}'),
    }));

  if (auth.role === 'student') {
    const stu = db.prepare('SELECT * FROM students WHERE sid = ? AND college_code = ?').get(auth.sid, collegeCode);
    user = mapStudent(stu);
    if (user) {
      user.college = activeCollege.name;
      user.collegeCode = activeCollege.code;
    }
    reports = allReportRows
      .filter((r) => r.sid === auth.sid || r.mobile === auth.mobile || r.by_name === user?.name)
      .map((r) => mapReport(r, true));
    contacts = db
      .prepare('SELECT id, name, ph, rel FROM trusted_contacts WHERE student_sid = ? ORDER BY id ASC')
      .all(auth.sid);
    sos = db
      .prepare('SELECT * FROM sos_alerts WHERE college_code = ? AND (sid = ? OR mobile = ?) ORDER BY time DESC LIMIT 15')
      .all(collegeCode, auth.sid, auth.mobile)
      .map(mapSos);
    const bk = db.prepare('SELECT slot FROM counselling_bookings WHERE student_sid = ?').get(auth.sid);
    booking = bk ? bk.slot : null;
  } else if (auth.role === 'coordinator') {
    const me = staffRows.find((s) => s.id === auth.staffId);
    user = me ? mapStaffPublic(me) : null;
    const isActingTempAdmin = Boolean(activeDelegation && activeDelegation.staffId === auth.staffId);
    reports = isActingTempAdmin
      ? allReportRows.map((r) => mapReport(r, false))
      : allReportRows
          .filter((r) => {
            const ids = r.assigned_ids_json ? JSON.parse(r.assigned_ids_json) : [];
            return !r.is_spam && ((Array.isArray(ids) && ids.includes(auth.staffId)) || r.assigned_to === auth.staffId);
          })
          .map((r) => mapReport(r, false));
    if ((me && me.sos) || isActingTempAdmin) {
      sos = db
        .prepare('SELECT * FROM sos_alerts WHERE college_code = ? ORDER BY time DESC LIMIT 50')
        .all(collegeCode)
        .map(mapSos);
    }
    if (isActingTempAdmin) {
      notes = db
        .prepare('SELECT id, to_staff as "to", time, txt FROM dispatch_notes WHERE college_code = ? ORDER BY idx DESC LIMIT 50')
        .all(collegeCode);
      rules = Object.fromEntries(
        db
          .prepare('SELECT rule_key, staff_id FROM routing_rules WHERE college_code = ?')
          .all(collegeCode)
          .map((x) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id])
      );
    }
  } else if (auth.role === 'admin') {
    user = { role: 'admin', collegeCode: activeCollege.code, collegeName: activeCollege.name };
    reports = allReportRows.map((r) => mapReport(r, false));
    sos = db
      .prepare('SELECT * FROM sos_alerts WHERE college_code = ? ORDER BY time DESC LIMIT 100')
      .all(collegeCode)
      .map(mapSos);
    notes = db
      .prepare('SELECT id, to_staff as "to", time, txt FROM dispatch_notes WHERE college_code = ? ORDER BY idx DESC LIMIT 50')
      .all(collegeCode);
    rules = Object.fromEntries(
      db
        .prepare('SELECT rule_key, staff_id FROM routing_rules WHERE college_code = ?')
        .all(collegeCode)
        .map((x) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id])
    );
  }

  const ridePools = db
    .prepare('SELECT * FROM ride_pools WHERE college_code = ? ORDER BY created_at DESC LIMIT 50')
    .all(collegeCode)
    .map(mapRidePool);
  const questionPapers = db
    .prepare('SELECT * FROM question_papers WHERE college_code = ? ORDER BY created_at DESC LIMIT 80')
    .all(collegeCode)
    .map(mapQuestionPaper);
  const emergencyBroadcasts = db
    .prepare('SELECT * FROM emergency_broadcasts WHERE college_code = ? ORDER BY created_at DESC LIMIT 20')
    .all(collegeCode)
    .map(mapEmergencyBroadcast);

  return {
    college: activeCollege,
    colleges,
    campuses: CAMPUSES,
    locs: LOCS,
    wings,
    staff,
    user,
    role: auth.role,
    staffId: auth.staffId || null,
    stats: {
      totalReports: totalReportsCount,
      resolvedReports: resolvedReportsCount,
    },
    reports,
    sos,
    contacts,
    notifications: notifs,
    ann,
    annDismissed,
    notes,
    rules,
    booking,
    ridePools,
    questionPapers,
    emergencyBroadcasts,
    adminDelegation: activeDelegation,
  };
}

module.exports = {
  mapStudent,
  mapStaffPublic,
  mapWing,
  mapReport,
  mapSos,
  mapRidePool,
  mapQuestionPaper,
  mapEmergencyBroadcast,
  getBootstrapPayload,
};
