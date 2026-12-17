const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

const testDbPath = path.join(__dirname, '..', 'data', 'test-campusguard.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.DB_PATH = testDbPath;
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/server');

function request(port, method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode, data: data ? JSON.parse(data) : null });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  const app = createApp();
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const port = server.address().port;

  try {
    const root = await request(port, 'GET', '/');
    assert.strictEqual(root.status, 200);
    assert.strictEqual(root.data.ok, true);

    const apiRoot = await request(port, 'GET', '/api');
    assert.strictEqual(apiRoot.status, 200);
    assert.strictEqual(apiRoot.data.ok, true);

    const health = await request(port, 'GET', '/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.ok, true);

    // 0. Strict 2-college directory check
    const cols = await request(port, 'GET', '/api/auth/colleges');
    assert.strictEqual(cols.status, 200);
    assert.strictEqual(cols.data.colleges.length, 2);
    assert.ok(cols.data.colleges.some((c) => c.code === 'GFIT' && c.enabled === true));
    assert.ok(cols.data.colleges.some((c) => c.code === 'HCE' && c.enabled === true));

    // Cross-college student login MUST fail! (GF101 trying to log into HCE)
    const crossStudent = await request(port, 'POST', '/api/auth/student/send-otp', {
      collegeCode: 'HCE',
      mobile: '9000000001',
      sid: 'GF101',
    });
    assert.strictEqual(crossStudent.status, 404);

    // Cross-college coordinator login MUST fail! (GF-C1 trying to log into HCE)
    const crossCoord = await request(port, 'POST', '/api/auth/coordinator/login', {
      collegeCode: 'HCE',
      cid: 'GF-C1',
      password: '1234',
    });
    assert.strictEqual(crossCoord.status, 401);

    // 1. Student OTP login flow for College 1 (GFIT)
    const otpReq = await request(port, 'POST', '/api/auth/student/send-otp', {
      collegeCode: 'GFIT',
      mobile: '9000000001',
      sid: 'GF101',
    });
    assert.strictEqual(otpReq.status, 200);
    assert.ok(otpReq.data.debugOtp);

    const verifyReq = await request(port, 'POST', '/api/auth/student/verify-otp', {
      collegeCode: 'GFIT',
      mobile: '9000000001',
      sid: 'GF101',
      otp: otpReq.data.debugOtp,
    });
    assert.strictEqual(verifyReq.status, 200);
    assert.ok(verifyReq.data.token);
    const studentToken = verifyReq.data.token;
    assert.strictEqual(verifyReq.data.bootstrap.role, 'student');
    assert.strictEqual(verifyReq.data.bootstrap.college.code, 'GFIT');

    // 2. Submit Report + AI triage + Auto-assign (GFIT coordinator)
    const repReq = await request(
      port,
      'POST',
      '/api/reports',
      {
        mod: 'women',
        type: 'Unsafe area',
        text: 'Street lights broken and dark pathway near Hostel B gate',
        loc: 'Hostel B',
        anon: true,
      },
      studentToken
    );
    assert.strictEqual(repReq.status, 201);
    assert.strictEqual(repReq.data.report.mod, 'women');
    assert.strictEqual(repReq.data.report.p, 'Medium');
    assert.strictEqual(repReq.data.assignedCoordinator.id, 'GF-H1');

    // 3. Trusted Contacts + Counselling Booking
    const addContact = await request(
      port,
      'POST',
      '/api/contacts',
      { name: 'Ramesh', ph: '9848099911', rel: 'Friend' },
      studentToken
    );
    assert.strictEqual(addContact.status, 201);
    assert.ok(addContact.data.contacts.some((c) => c.name === 'Ramesh'));

    const book = await request(port, 'POST', '/api/counselling/book', { slot: 'Tomorrow 11:00 AM' }, studentToken);
    assert.strictEqual(book.status, 200);
    assert.strictEqual(book.data.booking, 'Tomorrow 11:00 AM');

    // 4. Trigger SOS & update live GPS
    const sosReq = await request(
      port,
      'POST',
      '/api/sos',
      { lat: 17.3461, lng: 78.722, targets: ['Parent (GFIT)'] },
      studentToken
    );
    assert.strictEqual(sosReq.status, 201);
    assert.strictEqual(sosReq.data.sos.status, 'Active');

    const locUpd = await request(
      port,
      'PATCH',
      `/api/sos/${sosReq.data.sos.id}/location`,
      { lat: 17.347, lng: 78.723 },
      studentToken
    );
    assert.strictEqual(locUpd.status, 200);
    assert.strictEqual(locUpd.data.sos.lat, 17.347);

    // 5. Role-based access check: student cannot call admin rebalance
    const forbidden = await request(port, 'POST', '/api/admin/rebalance', {}, studentToken);
    assert.strictEqual(forbidden.status, 403);

    // 6. Coordinator login (GF-C1 / 1234)
    const goodCoord = await request(port, 'POST', '/api/auth/coordinator/login', {
      collegeCode: 'GFIT',
      cid: 'GF-C1',
      password: '1234',
    });
    assert.strictEqual(goodCoord.status, 200);
    assert.strictEqual(goodCoord.data.bootstrap.college.code, 'GFIT');

    const badCoord = await request(port, 'POST', '/api/auth/coordinator/login', {
      collegeCode: 'GFIT',
      cid: 'GF-C1',
      password: 'wrong',
    });
    assert.strictEqual(badCoord.status, 401);

    // 7. Admin login & cross-college data isolation check
    const gfitAdmin = await request(port, 'POST', '/api/auth/admin/login', {
      collegeCode: 'GFIT',
      password: '1234',
    });
    assert.strictEqual(gfitAdmin.status, 200);
    assert.ok(gfitAdmin.data.bootstrap.reports.some((r) => r.id === repReq.data.report.id));

    const hceAdmin = await request(port, 'POST', '/api/auth/admin/login', {
      collegeCode: 'HCE',
      password: '1234',
    });
    assert.strictEqual(hceAdmin.status, 200);
    assert.strictEqual(hceAdmin.data.bootstrap.college.code, 'HCE');
    assert.ok(!hceAdmin.data.bootstrap.reports.some((r) => r.id === repReq.data.report.id));
    assert.ok(!hceAdmin.data.bootstrap.staff.some((s) => s.cid.startsWith('GF-')));

    // Cleanup SOS
    const resSos = await request(port, 'POST', `/api/sos/${sosReq.data.sos.id}/resolve`, {}, studentToken);
    assert.strictEqual(resSos.status, 200);
    assert.strictEqual(resSos.data.sos.status, 'Handled');

    // 8. Carpool & Bikepool test
    const rideCreate = await request(
      port,
      'POST',
      '/api/rides',
      {
        mode: 'Bike',
        fromLoc: 'Madhapur',
        toLoc: 'GFIT Main Gate',
        departureTime: '08:10 AM',
        seatsTotal: 1,
        vehicleInfo: 'Activa TS07',
      },
      studentToken
    );
    assert.strictEqual(rideCreate.status, 201);
    assert.strictEqual(rideCreate.data.ride.mode, 'Bike');

    // 9. SmartLib access control (student blocked 403, coordinator/admin upload PDF allowed)
    const studentPaperForbidden = await request(
      port,
      'POST',
      '/api/papers',
      {
        subjectCode: 'CS701',
        subjectName: 'Cloud Computing',
        department: 'CSE',
        semester: 'Sem 5',
        fileData: 'data:application/pdf;base64,JVBERi0xLjQ=',
      },
      studentToken
    );
    assert.strictEqual(studentPaperForbidden.status, 403);

    const gfitAdminToken = gfitAdmin.data.token;
    const paperCreate = await request(
      port,
      'POST',
      '/api/papers',
      {
        subjectCode: 'CS701',
        subjectName: 'Cloud Computing',
        department: 'CSE',
        semester: 'Sem 5',
        docType: 'Model Paper',
        fileName: 'CS701_ModelPaper.pdf',
        mimeType: 'application/pdf',
        fileData: 'data:application/pdf;base64,JVBERi0xLjQK',
      },
      gfitAdminToken
    );
    assert.strictEqual(paperCreate.status, 201);
    const dl = await request(port, 'POST', `/api/papers/${paperCreate.data.paper.id}/download`, {}, studentToken);
    assert.strictEqual(dl.status, 200);
    assert.strictEqual(dl.data.paper.downloads, 1);

    // 10. AI Evidence Verification + Emergency Auto-Broadcast test
    const fakeFire = await request(
      port,
      'POST',
      '/api/reports',
      {
        mod: 'medical',
        type: 'Fire or smoke',
        text: 'Fire accident spotted near Block C lab',
        loc: 'Block C',
        photo: 'data:image/jpeg;base64,/9j/4AAQ',
        mediaMeta: { fileName: 'midjourney_fire_render.png', mimeType: 'image/png', width: 1024, height: 1024, fileSize: 80000 },
      },
      studentToken
    );
    assert.strictEqual(fakeFire.status, 201);
    assert.strictEqual(fakeFire.data.report.aiVerification.status, 'SUSPECTED_AI_FAKE');
    assert.strictEqual(fakeFire.data.report.broadcastStatus, 'PENDING_ADMIN');
    assert.strictEqual(fakeFire.data.emergencyBroadcast, null);

    const realFire = await request(
      port,
      'POST',
      '/api/reports',
      {
        mod: 'medical',
        type: 'Fire or smoke',
        text: 'Real fire accident and heavy smoke in Block C 2nd floor',
        loc: 'Block C',
        photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD',
        mediaMeta: { fileName: 'IMG_20261205_1201.jpg', mimeType: 'image/jpeg', width: 720, height: 540, fileSize: 120000 },
      },
      studentToken
    );
    assert.strictEqual(realFire.status, 201);
    assert.strictEqual(realFire.data.report.aiVerification.status, 'VERIFIED_REAL');
    assert.strictEqual(realFire.data.report.clusterCount, 2);
    assert.strictEqual(realFire.data.report.broadcastStatus, 'AUTO_AI_BROADCAST');
    assert.ok(realFire.data.emergencyBroadcast);
    assert.strictEqual(realFire.data.emergencyBroadcast.status, 'ACTIVE');

    // 11. Second wing coordinator login (GF-C1B), multi-coord PATCH, targeted notifications & spam flagging
    const secondCoord = await request(port, 'POST', '/api/auth/coordinator/login', {
      collegeCode: 'GFIT',
      cid: 'GF-C1B',
      password: '1234',
    });
    assert.strictEqual(secondCoord.status, 200);
    assert.strictEqual(secondCoord.data.bootstrap.staffId, 'GF-H2');

    const multiAssign = await request(
      port,
      'PATCH',
      `/api/reports/${repReq.data.report.id}`,
      { assignedIds: ['GF-W1', 'GF-W2'] },
      gfitAdminToken
    );
    assert.strictEqual(multiAssign.status, 200);
    assert.deepStrictEqual(multiAssign.data.report.assignedIds, ['GF-W1', 'GF-W2']);

    const gibberishSpam = await request(
      port,
      'POST',
      '/api/reports',
      { mod: 'green', type: 'Other', text: 'aaaaaaaaaaaaa spam', loc: 'Block C' },
      studentToken
    );
    assert.strictEqual(gibberishSpam.status, 400);

    const markSpam = await request(
      port,
      'POST',
      `/api/reports/${repReq.data.report.id}/mark-spam`,
      { isSpam: true, reason: 'Duplicate test report' },
      gfitAdminToken
    );
    assert.strictEqual(markSpam.status, 200);
    assert.strictEqual(markSpam.data.report.isSpam, true);

    const rideFlag = await request(
      port,
      'POST',
      `/api/rides/${rideCreate.data.ride.id}/flag-spam`,
      {},
      studentToken
    );
    assert.strictEqual(rideFlag.status, 200);
    assert.strictEqual(rideFlag.data.ride.spamReports, 1);

    const paperFlag = await request(
      port,
      'POST',
      `/api/papers/${paperCreate.data.paper.id}/flag-spam`,
      {},
      studentToken
    );
    assert.strictEqual(paperFlag.status, 200);
    assert.strictEqual(paperFlag.data.paper.spamReports, 1);

    // 12. Coordinator leave verification, absent skip, student urgent reassign & read-only Admin Delegation
    const stu2Login = await request(port, 'POST', '/api/auth/student/verify-otp', {
      collegeCode: 'GFIT',
      mobile: '9000000002',
      sid: 'GF102',
      otp: '1234',
    });
    assert.strictEqual(stu2Login.status, 200);
    const student2Token = stu2Login.data.token;

    const coordToken = goodCoord.data.token;
    const coordStaffId = goodCoord.data.bootstrap.staffId;
    const unverifiedLeave = await request(port, 'POST', '/api/coordinator/leave', { onLeave: true, days: 2 }, coordToken);
    assert.strictEqual(unverifiedLeave.status, 403);

    const adminApproveLeave = await request(
      port,
      'POST',
      `/api/admin/staff/${coordStaffId}/leave`,
      { leaveApproved: true, onLeave: true, days: 2, leaveReason: 'Medical leave letter #14' },
      gfitAdminToken
    );
    assert.strictEqual(adminApproveLeave.status, 200);
    const approvedStaff = adminApproveLeave.data.staff.find((s) => s.id === coordStaffId);
    assert.strictEqual(approvedStaff.onLeave, true);
    assert.strictEqual(approvedStaff.leaveApproved, true);

    // New Green Wing low-priority report by Diya (GF102) should skip absent GF-H1 and assign to active colleague GF-H2
    const skipAbsentRep = await request(
      port,
      'POST',
      '/api/reports',
      { mod: 'green', type: 'Water leakage', text: 'Tap leaking behind Hostel B washroom area', loc: 'Hostel B' },
      student2Token
    );
    assert.strictEqual(skipAbsentRep.status, 201);
    assert.strictEqual(skipAbsentRep.data.report.to, 'GF-H2');

    // Now test student urgent reassignment on a paused report held by GF-H1 (R1001)
    const urgentReassign = await request(
      port,
      'POST',
      '/api/reports/R1001/request-reassign',
      {},
      studentToken
    );
    assert.strictEqual(urgentReassign.status, 200);
    assert.strictEqual(urgentReassign.data.report.urgentReassignRequested, true);
    assert.strictEqual(urgentReassign.data.reassignedTo.id, 'GF-H2');

    // Assign GF-H1 as 1-day Read-Only Temp Admin
    const delSet = await request(
      port,
      'POST',
      '/api/admin/delegation',
      { active: true, staffId: coordStaffId, allowedFeatures: ['overview', 'reports', 'history'], days: 1 },
      gfitAdminToken
    );
    assert.strictEqual(delSet.status, 200);
    assert.strictEqual(delSet.data.adminDelegation.active, true);

    const tempCsv = await request(port, 'GET', '/api/admin/export-csv', null, coordToken);
    assert.strictEqual(tempCsv.status, 200);
    assert.ok(String(tempCsv.data.csv).includes('id,wing,issue'));

    const tempMutBlocked = await request(port, 'POST', '/api/admin/rebalance', {}, coordToken);
    assert.strictEqual(tempMutBlocked.status, 403);

    // Cleanup leave & delegation
    await request(port, 'POST', `/api/admin/staff/${coordStaffId}/leave`, { leaveApproved: false, onLeave: false }, gfitAdminToken);
    await request(port, 'POST', '/api/admin/delegation', { active: false }, gfitAdminToken);

    // 13. WhatsApp-style Anonymous Group Chat (anon only, disabled when Resolved) + Admin Knowledge AI + Anti-Fake Phash/MockGPS
    const nonAnonChatForbidden = await request(port, 'POST', `/api/reports/${skipAbsentRep.data.report.id}/chat`, { text: 'Hello' }, student2Token);
    assert.strictEqual(nonAnonChatForbidden.status, 403);

    const anonChatSend = await request(port, 'POST', `/api/reports/${repReq.data.report.id}/chat`, { text: 'Please check near the East gate.' }, studentToken);
    assert.strictEqual(anonChatSend.status, 200);
    assert.strictEqual(anonChatSend.data.report.chat[0].f, 'Anonymous');

    const womenCoord = await request(port, 'POST', '/api/auth/coordinator/login', { collegeCode: 'GFIT', cid: 'GF-C3', password: '1234' });
    assert.strictEqual(womenCoord.status, 200);
    const coordChatSend = await request(port, 'POST', `/api/reports/${repReq.data.report.id}/chat`, { text: 'Patrol team reached East gate.' }, womenCoord.data.token);
    assert.strictEqual(coordChatSend.status, 200);
    assert.strictEqual(coordChatSend.data.report.chat[1].senderRole, 'coordinator');

    // Resolve report -> chat must be disabled (403)
    await request(port, 'POST', `/api/reports/${repReq.data.report.id}/update`, { text: 'Light repaired and area secured.', resolve: true }, gfitAdminToken);
    const closedChatForbidden = await request(port, 'POST', `/api/reports/${repReq.data.report.id}/chat`, { text: 'One more thing' }, studentToken);
    assert.strictEqual(closedChatForbidden.status, 403);

    // Admin AI knowledge query ($0 local knowledge guide)
    const aiKnowledge = await request(port, 'POST', '/api/admin/ai-chat', { query: 'How does coordinator leave verification work?' }, gfitAdminToken);
    assert.strictEqual(aiKnowledge.status, 200);
    assert.ok(aiKnowledge.data.answer.includes('Leave'));

    console.log('All CampusGuard Backend API tests passed!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
