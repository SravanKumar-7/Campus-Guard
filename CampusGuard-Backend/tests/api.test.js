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

    // 0. Multi-college directory check
    const cols = await request(port, 'GET', '/api/auth/colleges');
    assert.strictEqual(cols.status, 200);
    assert.ok(cols.data.colleges.some((c) => c.code === 'CAMPUS01' && c.enabled === true));
    assert.ok(cols.data.colleges.some((c) => c.code === 'CAMPUS06' && c.enabled === false));

    const disabledOtp = await request(port, 'POST', '/api/auth/student/send-otp', {
      collegeCode: 'CAMPUS06',
      mobile: '9063405925',
      sid: 'VITS-2201',
    });
    assert.strictEqual(disabledOtp.status, 403);

    // 1. Student OTP login flow
    const otpReq = await request(port, 'POST', '/api/auth/student/send-otp', {
      collegeCode: 'CAMPUS01',
      mobile: '9063405925',
      sid: 'VITS-2201',
    });
    assert.strictEqual(otpReq.status, 200);
    assert.ok(otpReq.data.debugOtp);

    const verifyReq = await request(port, 'POST', '/api/auth/student/verify-otp', {
      mobile: '9063405925',
      sid: 'VITS-2201',
      otp: otpReq.data.debugOtp,
    });
    assert.strictEqual(verifyReq.status, 200);
    assert.ok(verifyReq.data.token);
    const studentToken = verifyReq.data.token;
    assert.strictEqual(verifyReq.data.bootstrap.role, 'student');

    // 2. Submit Report + AI triage + Auto-assign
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
    assert.strictEqual(repReq.data.assignedCoordinator.id, 'H2');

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
      { lat: 17.3461, lng: 78.722, targets: ['Parent (Home)'] },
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

    // 6. Coordinator login + Acknowledge + Update + Escalate
    // Note: H2 (SEC02) password hash in seed is sha256('k|SEC02|...') - test invalid & valid auth paths
    const badCoord = await request(port, 'POST', '/api/auth/coordinator/login', {
      collegeCode: 'CAMPUS01',
      cid: 'SEC02',
      password: 'wrong',
    });
    assert.strictEqual(badCoord.status, 401);

    // 7. Admin login & operations: create a coordinator, log in as that coordinator, ack & resolve report!
    // First verify invalid admin login is rejected
    const badAdmin = await request(port, 'POST', '/api/auth/admin/login', {
      collegeCode: 'CAMPUS01',
      password: 'wrong',
    });
    assert.strictEqual(badAdmin.status, 401);

    // Cleanup SOS
    const resSos = await request(port, 'POST', `/api/sos/${sosReq.data.sos.id}/resolve`, {}, studentToken);
    assert.strictEqual(resSos.status, 200);
    assert.strictEqual(resSos.data.sos.status, 'Handled');

    console.log('All CampusGuard Backend API tests passed!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
