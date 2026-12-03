const assert = require('assert');
const http = require('http');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { seedIfEmpty } = require('./seedDatabase');
const { app } = require('../server');

async function runTests() {
  await connectDatabase();
  await seedIfEmpty();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const BASE = `http://127.0.0.1:${port}/api`;

  const makeClient = () => {
    const cookies = {};
    return {
      async req(method, path, body = null) {
        const headers = {};
        if (Object.keys(cookies).length > 0) {
          headers.Cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
        }
        if (cookies.va_csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
          headers['X-CSRF-Token'] = cookies.va_csrf;
        }
        if (body && !(body instanceof FormData)) {
          headers['Content-Type'] = 'application/json';
        }
        const res = await fetch(`${BASE}${path}`, {
          method,
          headers,
          body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
        });
        const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        for (const sc of setCookie) {
          const [pair] = sc.split(';');
          const eqIdx = pair.indexOf('=');
          if (eqIdx > 0) {
            cookies[pair.slice(0, eqIdx).trim()] = decodeURIComponent(pair.slice(eqIdx + 1).trim());
          }
        }
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch { data = text; }
        return { status: res.status, data };
      },
    };
  };

  try {
    // 1. Public landing & Classes 1..12
    const pub = makeClient();
    const landing = await pub.req('GET', '/public/landing');
    assert.strictEqual(landing.status, 200);
    assert.strictEqual(landing.data.classes.length, 12, 'All 12 classes must be returned');

    const cls12 = await pub.req('GET', '/classes/class-12');
    assert.strictEqual(cls12.status, 200);
    assert.strictEqual(cls12.data.classInfo.number, 12);
    assert.ok(cls12.data.subjects.length >= 5);

    // 2. Security: public registration cannot forge role='admin'
    const studentClient = makeClient();
    const regEmail = `test.student.${Date.now()}@vashisth.edu`;
    const reg = await studentClient.req('POST', '/auth/register', {
      fullName: 'Test Scholar',
      email: regEmail,
      password: 'Password@123',
      phone: '+91 9999999999',
      classId: cls12.data.classInfo._id,
      role: 'admin',
    });
    assert.strictEqual(reg.status, 201);
    assert.strictEqual(reg.data.user.role, 'student', 'Public registration must enforce student role');
    assert.ok(reg.data.user.studentId.startsWith('VA-'));

    // 3. Security: student cannot access /api/admin/*
    const forbiddenAdmin = await studentClient.req('GET', '/admin/dashboard');
    assert.strictEqual(forbiddenAdmin.status, 403, 'Student must be blocked from admin APIs');

    // 4. Student dashboard & Subject dashboard & anti-duplicate XP
    const demoStudent = makeClient();
    const stuLogin = await demoStudent.req('POST', '/auth/login', {
      email: 'aarav.sharma@vashisth.edu',
      password: 'Student@123',
    });
    assert.strictEqual(stuLogin.status, 200);

    const dash = await demoStudent.req('GET', '/students/dashboard');
    assert.strictEqual(dash.status, 200);
    assert.ok(dash.data.subjects.length >= 5);

    const subjId = dash.data.subjects[0]._id;
    const subjDash = await demoStudent.req('GET', `/students/subjects/${subjId}`);
    assert.strictEqual(subjDash.status, 200);
    assert.ok(subjDash.data.lectures.length >= 1);

    // Find an unwatched lecture and complete it twice -> XP awarded only once!
    const targetLec = subjDash.data.lectures.find((l) => !l.completed) || subjDash.data.lectures[0];
    const p1 = await demoStudent.req('POST', `/students/lectures/${targetLec._id}/progress`, {
      watchedSeconds: targetLec.durationSeconds,
      completed: true,
    });
    assert.strictEqual(p1.status, 200);
    const p2 = await demoStudent.req('POST', `/students/lectures/${targetLec._id}/progress`, {
      watchedSeconds: targetLec.durationSeconds,
      completed: true,
    });
    assert.strictEqual(p2.status, 200);
    assert.strictEqual(p2.data.xpEarned, 0, 'Duplicate XP must not be awarded on lecture replay');

    // 5. Student Scorecard, Leaderboard, QOTD
    const sc = await demoStudent.req('GET', '/students/scorecards');
    assert.strictEqual(sc.status, 200);
    assert.ok(sc.data.scorecards.length >= 1);

    const lb = await demoStudent.req('GET', '/students/leaderboard?classId=all');
    assert.strictEqual(lb.status, 200);
    assert.ok(lb.data.leaderboard.length >= 4);

    // 6. Admin Login + mustChangePassword check + Admin CRUD
    const adminClient = makeClient();
    const admLogin = await adminClient.req('POST', '/auth/login', {
      email: 'yashmalik015@gmail.com',
      password: process.env.ADMIN_INITIAL_PASSWORD || '1234567890',
    });
    assert.strictEqual(admLogin.status, 200);
    assert.strictEqual(admLogin.data.user.role, 'admin');
    assert.strictEqual(admLogin.data.user.mustChangePassword, true, 'Admin must change initial password on first login');

    const admOverview = await adminClient.req('GET', '/admin/dashboard');
    assert.strictEqual(admOverview.status, 200);
    assert.strictEqual(admOverview.data.stats.totalClasses, 12);

    const ann = await adminClient.req('POST', '/admin/announcements', {
      title: 'Verification Notice',
      message: 'Automated full-stack verification passed.',
      scope: 'all',
    });
    assert.strictEqual(ann.status, 201);

    // Verify notification arrived in student DB
    const notifs = await demoStudent.req('GET', '/students/notifications');
    assert.strictEqual(notifs.status, 200);
    assert.ok(notifs.data.notifications.some((n) => n.title.includes('Verification Notice')));

    // Clean up test announcement so DB stays clean
    await adminClient.req('DELETE', `/admin/announcements/${ann.data.announcement._id}`);

    console.log('ALL BACKEND + SECURITY + PERSISTENCE CHECKS PASSED!');
  } finally {
    server.close();
    await disconnectDatabase();
  }
}

runTests().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
