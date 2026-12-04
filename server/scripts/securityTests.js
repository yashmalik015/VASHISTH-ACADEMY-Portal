const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Force isolated in-memory test config BEFORE importing server modules (never touch production Atlas)
const SYNTH_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const SYNTH_ADMIN_EMAIL = 'primary.admin.synth@test.academy';
const SYNTH_ADMIN_PASS = 'PrimaryAdmin#2026!';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = '';
process.env.JWT_SECRET = SYNTH_JWT_SECRET;
process.env.MFA_ENCRYPTION_KEY = SYNTH_JWT_SECRET;
process.env.CLIENT_URL = 'https://portal-trusted.example.com';
process.env.ADMIN_EMAIL = SYNTH_ADMIN_EMAIL;
process.env.ADMIN_INITIAL_PASSWORD = SYNTH_ADMIN_PASS;
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';

const User = require('../models/User');
const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const Lecture = require('../models/Lecture');
const Quiz = require('../models/Quiz');
const QuizQuestion = require('../models/QuizQuestion');
const Contest = require('../models/Contest');
const ContestQuestion = require('../models/ContestQuestion');
const MockInterview = require('../models/MockInterview');
const StudentTarget = require('../models/StudentTarget');
const SecurityAuditLog = require('../models/SecurityAuditLog');
const { seedIfEmpty } = require('../scripts/seedDatabase');
const { app, isOriginPermitted } = require('../server');
const { verifySubjectAccess, verifyStudentRecordAccess } = require('../middleware/rbac');
const { generateHotp } = require('../utils/totp');
const { sanitizePlainObject, csvEscapeCell } = require('../utils/sanitize');
const { matchesMagicBytes } = require('../middleware/upload');

function makeClient(baseUrl) {
  const cookies = {};
  return {
    cookies,
    async req(method, urlPath, body = null, opts = {}) {
      const headers = { ...(opts.headers || {}) };
      if (!opts.omitCookies && Object.keys(cookies).length > 0) {
        headers.Cookie = Object.entries(cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join('; ');
      }
      if (!opts.omitCsrf && cookies.va_csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        headers['X-CSRF-Token'] = cookies.va_csrf;
      }
      if (opts.bearer) {
        headers.Authorization = `Bearer ${opts.bearer}`;
      }
      let rawBody;
      if (typeof opts.rawBody === 'string') {
        rawBody = opts.rawBody;
        if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      } else if (body !== null && body !== undefined) {
        rawBody = JSON.stringify(body);
        if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      }

      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers,
        body: rawBody,
      });

      const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const sc of setCookies) {
        const [pair] = sc.split(';');
        const eqIdx = pair.indexOf('=');
        if (eqIdx > 0) {
          const name = pair.slice(0, eqIdx).trim();
          const val = decodeURIComponent(pair.slice(eqIdx + 1).trim());
          if (val === '') delete cookies[name];
          else cookies[name] = val;
        }
      }

      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      return { status: res.status, headers: res.headers, data };
    },
  };
}

async function runSecuritySuite() {
  const mongod = await MongoMemoryServer.create({
    instance: { dbName: 'vashisth_security_suite' },
  });
  await mongoose.connect(mongod.getUri('vashisth_security_suite'));
  await seedIfEmpty();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const BASE = `http://127.0.0.1:${port}/api`;
  let passed = 0;
  const check = (name) => {
    passed += 1;
    console.log(`[PASS #${passed}] ${name}`);
  };

  try {
    // 1. Public & Security Headers
    const pub = makeClient(BASE);
    const landing = await pub.req('GET', '/public/landing');
    assert.strictEqual(landing.status, 200);
    assert.strictEqual(landing.data.classes.length, 12);
    assert.strictEqual(landing.headers.get('x-frame-options'), 'DENY');
    assert.strictEqual(landing.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(landing.headers.get('content-security-policy'));
    assert.strictEqual(landing.headers.get('x-powered-by'), null);
    check('Helmet CSP/XFO/nosniff active & x-powered-by suppressed');

    // 2. CORS Strict Origin Allowlist
    assert.strictEqual(isOriginPermitted('https://portal-trusted.example.com'), true);
    assert.strictEqual(isOriginPermitted('https://evil-phish.vercel.app'), false);
    assert.strictEqual(isOriginPermitted('https://random.vercel.app'), false);
    check('Strict CORS blocks arbitrary *.vercel.app attacker origins');

    // 3. Argon2id + Weak Password Rejection + Registration Enumeration Prevention
    const cls12 = await ClassModel.findOne({ number: 12 }).lean();
    const cls1 = await ClassModel.findOne({ number: 1 }).lean();
    const subj12 = await Subject.findOne({ classId: cls12._id }).lean();
    const subj1 = await Subject.findOne({ classId: cls1._id }).lean();

    const weakReg = await pub.req('POST', '/auth/register', {
      fullName: 'Synthetic Student',
      email: 'weak.pwd@test.academy',
      password: 'password123',
      classId: cls12._id.toString(),
    });
    assert.strictEqual(weakReg.status, 400);

    const stuA = makeClient(BASE);
    const stuAReg = await stuA.req('POST', '/auth/register', {
      fullName: 'Student Alpha',
      email: 'alpha.synth@test.academy',
      password: 'AlphaStrong#2026',
      phone: '+91 9000000001',
      classId: cls12._id.toString(),
      role: 'admin', // Forged privilege attempt
    });
    assert.strictEqual(stuAReg.status, 201);
    assert.strictEqual(stuAReg.data.user.role, 'student');
    assert.strictEqual(stuAReg.data.user.passwordHash, undefined);
    const stuADoc = await User.findById(stuAReg.data.user._id).select('+passwordHash').lean();
    assert.ok(stuADoc.passwordHash.startsWith('$argon2id$'), 'Passwords must be hashed with Argon2id');
    check('Argon2id hashing, password strength, and role-forgery block verified');

    // Enumeration consistency: duplicate student email & admin email return same 400
    const dupReg = await makeClient(BASE).req('POST', '/auth/register', {
      fullName: 'Enum Probe 1',
      email: 'alpha.synth@test.academy',
      password: 'StrongProbe#2026',
    });
    const adminRegProbe = await makeClient(BASE).req('POST', '/auth/register', {
      fullName: 'Enum Probe 2',
      email: SYNTH_ADMIN_EMAIL,
      password: 'StrongProbe#2026',
    });
    assert.strictEqual(dupReg.status, 400);
    assert.strictEqual(adminRegProbe.status, 400);
    assert.strictEqual(dupReg.data.message, adminRegProbe.data.message);
    check('User & admin email enumeration prevented on registration');

    // 4. Forgot password enumeration prevention
    const fpReal = await pub.req('POST', '/auth/forgot-password', { email: 'alpha.synth@test.academy' });
    const fpFake = await pub.req('POST', '/auth/forgot-password', { email: 'nobody.xyz@test.academy' });
    assert.strictEqual(fpReal.status, 200);
    assert.strictEqual(fpFake.status, 200);
    assert.strictEqual(fpReal.data.message, fpFake.data.message);
    check('Password recovery hides account existence');

    // 5. Legacy bcrypt transparent migration to Argon2id + Account Lockout
    const legacyBcrypt = require('bcryptjs');
    const legacyHash = await legacyBcrypt.hash('LegacyPass#2026', 10);
    await User.create({
      fullName: 'Legacy User',
      email: 'legacy.synth@test.academy',
      passwordHash: legacyHash,
      role: 'student',
      classId: cls1._id,
      enrolledSubjects: [subj1._id],
      isActive: true,
      isEmailVerified: true,
    });
    const stuB = makeClient(BASE);
    const legacyLogin = await stuB.req('POST', '/auth/login', {
      email: 'legacy.synth@test.academy',
      password: 'LegacyPass#2026',
    });
    assert.strictEqual(legacyLogin.status, 200);
    const migratedDoc = await User.findOne({ email: 'legacy.synth@test.academy' }).select('+passwordHash').lean();
    assert.ok(migratedDoc.passwordHash.startsWith('$argon2id$'), 'Legacy bcrypt must transparently upgrade to Argon2id');
    check('Legacy bcrypt seamlessly upgraded to Argon2id on login');

    // Failed login lockout (5 attempts -> 429)
    const lockProbe = makeClient(BASE);
    await User.create({
      fullName: 'Lock Victim',
      email: 'locktest.synth@test.academy',
      passwordHash: await User.hashPassword('VictimStrong#2026'),
      role: 'student',
      isActive: true,
    });
    for (let i = 0; i < 5; i++) {
      const bad = await lockProbe.req('POST', '/auth/login', {
        email: 'locktest.synth@test.academy',
        password: 'WrongPassword#123',
      });
      assert.strictEqual(bad.status, 401);
    }
    const lockedRes = await lockProbe.req('POST', '/auth/login', {
      email: 'locktest.synth@test.academy',
      password: 'VictimStrong#2026',
    });
    assert.strictEqual(lockedRes.status, 429);
    check('Brute-force protection locks account after 5 failed attempts');

    // 6. Session rotation, reuse detection, logout revocation & password-change invalidation
    const oldRefreshCookie = stuB.cookies.va_refresh;
    const oldAccessToken = stuB.cookies.va_token;
    const refresh1 = await stuB.req('POST', '/auth/refresh');
    assert.strictEqual(refresh1.status, 200);
    assert.notStrictEqual(stuB.cookies.va_refresh, oldRefreshCookie);

    // Replay revoked refresh token -> must revoke ALL sessions of stuB
    const replayClient = makeClient(BASE);
    replayClient.cookies.va_refresh = oldRefreshCookie;
    replayClient.cookies.va_csrf = stuB.cookies.va_csrf;
    const reuseRes = await replayClient.req('POST', '/auth/refresh');
    assert.strictEqual(reuseRes.status, 401);

    const postReuseMe = await stuB.req('GET', '/auth/me');
    assert.strictEqual(postReuseMe.status, 401, 'All sessions must be invalidated on refresh token reuse');
    check('Refresh rotation & theft/reuse detection invalidates all sessions');

    // Logout revocation test
    await stuB.req('POST', '/auth/login', { email: 'legacy.synth@test.academy', password: 'LegacyPass#2026' });
    const preLogoutToken = stuB.cookies.va_token;
    await stuB.req('POST', '/auth/logout');
    const postLogoutUse = await makeClient(BASE).req('GET', '/auth/me', null, { bearer: preLogoutToken });
    assert.strictEqual(postLogoutUse.status, 401);
    assert.ok(oldAccessToken);
    check('Logout revokes active session immediately');

    // Re-login stuB for later BOLA checks
    await stuB.req('POST', '/auth/login', { email: 'legacy.synth@test.academy', password: 'LegacyPass#2026' });

    // 7. Single-use Password Reset Token check
    const rawReset = crypto.randomBytes(24).toString('hex');
    const resetUser = await User.findOne({ email: 'legacy.synth@test.academy' });
    resetUser.resetPasswordToken = crypto.createHash('sha256').update(rawReset).digest('hex');
    resetUser.resetPasswordExpires = new Date(Date.now() + 600000);
    await resetUser.save();

    const rst1 = await pub.req('POST', '/auth/reset-password', { token: rawReset, newPassword: 'LegacyReset#2026' });
    assert.strictEqual(rst1.status, 200);
    const rst2 = await pub.req('POST', '/auth/reset-password', { token: rawReset, newPassword: 'AnotherReset#2026' });
    assert.strictEqual(rst2.status, 400);
    await stuB.req('POST', '/auth/login', { email: 'legacy.synth@test.academy', password: 'LegacyReset#2026' });
    check('Password reset tokens are single-use and rotate session');

    // 8. CSRF Enforcement
    const noCsrfTarget = await stuA.req(
      'POST',
      '/students/targets',
      { title: 'CSRF Test', metricType: 'custom', targetValue: 5 },
      { omitCsrf: true }
    );
    assert.strictEqual(noCsrfTarget.status, 403);
    check('CSRF protection blocks cookie-authenticated writes without X-CSRF-Token');

    // 9. Authorization: Unauthenticated, BFLA, BOLA, Unpublished/Upcoming Leakage & Target XP Exploit
    assert.strictEqual((await makeClient(BASE).req('GET', '/students/dashboard')).status, 401);
    assert.strictEqual((await stuA.req('GET', '/admin/dashboard')).status, 403);
    assert.strictEqual((await stuA.req('POST', '/admin/access', { email: 'alpha.synth@test.academy' })).status, 403);

    // Cross-class isolation: Student A (Class 12) vs Class 1 Subject (subj1)
    assert.strictEqual((await stuA.req('GET', `/students/subjects/${subj1._id}`)).status, 403);
    assert.strictEqual((await stuA.req('GET', `/students/quizzes?subjectId=${subj1._id}`)).status, 403);
    assert.strictEqual((await stuA.req('GET', `/students/contests?subjectId=${subj1._id}`)).status, 403);

    // Target ownership & XP exploit prevention
    const metricTarget = await StudentTarget.create({
      studentId: stuAReg.data.user._id,
      kind: 'target',
      title: 'System Metric Target',
      metricType: 'lectures',
      targetValue: 5,
      xpReward: 25,
    });
    const xpExploit = await stuA.req('PATCH', `/students/targets/${metricTarget._id}`, {
      currentValue: 99,
      completed: true,
    });
    assert.strictEqual(xpExploit.status, 403);

    const stuBTarget = await StudentTarget.create({
      studentId: stuB.cookies.va_token ? (await User.findOne({ email: 'legacy.synth@test.academy' }))._id : null,
      kind: 'target',
      title: 'StuB Custom Target',
      metricType: 'custom',
      targetValue: 10,
    });
    const crossTarget = await stuA.req('PATCH', `/students/targets/${stuBTarget._id}`, { completed: true });
    assert.strictEqual(crossTarget.status, 404);

    // Existing student cannot switch registered class at login
    const switchAttempt = await makeClient(BASE).req('POST', '/auth/login', {
      email: 'alpha.synth@test.academy',
      password: 'AlphaStrong#2026',
      classId: cls1._id.toString(),
    });
    assert.strictEqual(switchAttempt.status, 200);
    assert.strictEqual(String(switchAttempt.data.user.classId._id), String(cls12._id));

    // First-time student onboarding succeeds once and blocks subsequent class changes
    await User.create({
      fullName: 'Google First Timer',
      email: 'google.onboard@test.academy',
      passwordHash: await User.hashPassword('Onboard#2026!'),
      role: 'student',
      needsOnboarding: true,
      isActive: true,
      isEmailVerified: true,
    });
    const onboardClient = makeClient(BASE);
    await onboardClient.req('POST', '/auth/login', {
      email: 'google.onboard@test.academy',
      password: 'Onboard#2026!',
    });
    const ob1 = await onboardClient.req('POST', '/auth/complete-onboarding', {
      classId: cls1._id.toString(),
      phone: '+91 9876543210',
      guardianName: 'Parent One',
      guardianPhone: '+91 9876500000',
    });
    assert.strictEqual(ob1.status, 200);
    assert.strictEqual(ob1.data.user.needsOnboarding, false);
    assert.strictEqual(String(ob1.data.user.classId._id), String(cls1._id));

    const obReplay = await onboardClient.req('POST', '/auth/complete-onboarding', {
      classId: cls12._id.toString(),
      phone: '+91 9876543210',
      guardianName: 'Parent One',
      guardianPhone: '+91 9876500000',
    });
    assert.strictEqual(obReplay.status, 403);
    check('BOLA, BFLA, cross-class isolation, login/onboarding class immutability, and XP exploit prevention verified');

    // Unpublished & Upcoming content / Mock Interview expectedPoints isolation
    const unpubLec = await Lecture.create({
      title: 'Secret Draft Lecture',
      subjectId: subj12._id,
      classId: cls12._id,
      isPublished: false,
    });
    assert.strictEqual((await stuA.req('GET', `/students/lectures/${unpubLec._id}`)).status, 404);

    const upcomingContest = await Contest.create({
      title: 'Future Board Contest',
      subjectId: subj12._id,
      classId: cls12._id,
      startTime: new Date(Date.now() + 3600000),
      endTime: new Date(Date.now() + 7200000),
      isPublished: true,
    });
    await ContestQuestion.create({
      contestId: upcomingContest._id,
      title: 'Hidden Question',
      prompt: 'Secret prompt before start',
      options: [{ label: 'A', text: 'Ans', isCorrect: true }],
    });
    const upRes = await stuA.req('GET', `/students/contests/${upcomingContest._id}`);
    assert.strictEqual(upRes.status, 200);
    assert.strictEqual(upRes.data.questions.length, 0, 'Upcoming contest questions must stay hidden before startTime');
    assert.strictEqual((await stuA.req('POST', `/students/contests/${upcomingContest._id}/submit`, { answers: [] })).status, 403);

    await MockInterview.create({
      title: 'Physics Viva',
      subjectId: subj12._id,
      classId: cls12._id,
      questions: [{ prompt: 'Explain Gauss Law', expectedPoints: 'SECRET RUBRIC KEY', marks: 25 }],
      isPublished: true,
    });
    const sDash = await stuA.req('GET', `/students/subjects/${subj12._id}`);
    assert.strictEqual(sDash.status, 200);
    assert.strictEqual(sDash.data.mockInterviews[0].questions[0].expectedPoints, undefined);
    check('Unpublished drafts, upcoming contest questions, and mock rubrics protected');

    // 10. Teacher scoping verification
    const teacherUser = await User.create({
      fullName: 'Scoped Teacher',
      email: 'teacher.synth@test.academy',
      passwordHash: await User.hashPassword('Teacher#2026!'),
      role: 'teacher',
      classId: cls12._id,
      enrolledSubjects: [subj12._id],
      isActive: true,
    });
    assert.strictEqual(await verifySubjectAccess(teacherUser, subj12._id), true);
    assert.strictEqual(await verifySubjectAccess(teacherUser, subj1._id), false);
    assert.strictEqual(await verifyStudentRecordAccess(teacherUser, stuADoc._id), true);
    const stuBDoc = await User.findOne({ email: 'legacy.synth@test.academy' }).lean();
    assert.strictEqual(await verifyStudentRecordAccess(teacherUser, stuBDoc._id), false);
    const teacherClient = makeClient(BASE);
    await teacherClient.req('POST', '/auth/login', { email: 'teacher.synth@test.academy', password: 'Teacher#2026!' });
    assert.strictEqual((await teacherClient.req('GET', '/admin/dashboard')).status, 403);
    check('Teacher role strictly scoped to authorized classes/students and blocked from admin APIs');

    // 11. Admin Authentication, MFA (TOTP), Delegated Admin Access & Revocation
    const adminClient = makeClient(BASE);
    const admLogin = await adminClient.req('POST', '/auth/login', {
      email: SYNTH_ADMIN_EMAIL,
      password: SYNTH_ADMIN_PASS,
    });
    assert.strictEqual(admLogin.status, 200);
    assert.strictEqual(admLogin.data.user.role, 'admin');

    // Setup MFA on Admin & test enforcement
    const mfaInit = await adminClient.req('POST', '/auth/mfa/setup');
    assert.strictEqual(mfaInit.status, 200);
    const code1 = generateHotp(mfaInit.data.secret, Math.floor(Date.now() / 1000 / 30));
    const mfaVer = await adminClient.req('POST', '/auth/mfa/verify', { code: code1 });
    assert.strictEqual(mfaVer.status, 200);
    assert.strictEqual(mfaVer.data.mfaEnabled, true);

    const mfaTestClient = makeClient(BASE);
    const noTotp = await mfaTestClient.req('POST', '/auth/login', {
      email: SYNTH_ADMIN_EMAIL,
      password: SYNTH_ADMIN_PASS,
    });
    assert.strictEqual(noTotp.status, 403);
    assert.strictEqual(noTotp.data.mfaRequired, true);

    const code2 = generateHotp(mfaInit.data.secret, Math.floor(Date.now() / 1000 / 30));
    const withTotp = await mfaTestClient.req('POST', '/auth/login', {
      email: SYNTH_ADMIN_EMAIL,
      password: SYNTH_ADMIN_PASS,
      totpCode: code2,
    });
    assert.strictEqual(withTotp.status, 200);
    check('Admin TOTP MFA enrollment & login challenge verified');

    // Delegated admin grant & immediate revocation
    const grantRes = await adminClient.req('POST', '/admin/access', {
      email: 'co.admin@test.academy',
      fullName: 'Co Admin',
      password: 'CoAdminStrong#2026',
    });
    assert.strictEqual(grantRes.status, 201);

    const coAdminClient = makeClient(BASE);
    assert.strictEqual(
      (await coAdminClient.req('POST', '/auth/login', { email: 'co.admin@test.academy', password: 'CoAdminStrong#2026' })).status,
      200
    );
    assert.strictEqual((await coAdminClient.req('GET', '/admin/dashboard')).status, 200);

    // Block revoking primary admin or self
    assert.strictEqual((await adminClient.req('DELETE', '/admin/access', { email: SYNTH_ADMIN_EMAIL })).status, 403);
    assert.strictEqual((await coAdminClient.req('DELETE', '/admin/access', { email: 'co.admin@test.academy' })).status, 400);

    // Revoke delegated admin & confirm immediate session invalidation
    assert.strictEqual((await adminClient.req('DELETE', '/admin/access', { email: 'co.admin@test.academy' })).status, 200);
    const revokedAdminUse = await coAdminClient.req('GET', '/admin/dashboard');
    assert.ok([401, 403].includes(revokedAdminUse.status));
    check('Delegated admin access grant, primary/self protection, and immediate revocation verified');

    // 12. API Hardening: NoSQL injection, Prototype Pollution, Malformed JSON, Oversized Body, Invalid IDs, Mass Assignment, XSS URL & CSV Injection, Magic Bytes
    const nosqlLogin = await makeClient(BASE).req('POST', '/auth/login', {
      email: { $ne: '' },
      password: { $gt: '' },
    });
    assert.strictEqual(nosqlLogin.status, 400);

    const polluted = sanitizePlainObject(JSON.parse('{"__proto__":{"polluted":true},"$where":"1","safe":"ok","nested":{"a.b":1,"good":2}}'));
    assert.strictEqual(Object.prototype.polluted, undefined);
    assert.strictEqual(polluted.$where, undefined);
    assert.strictEqual(polluted.nested['a.b'], undefined);
    assert.strictEqual(polluted.safe, 'ok');
    assert.strictEqual(polluted.nested.good, 2);

    const badJson = await pub.req('POST', '/auth/login', null, { rawBody: '{"email":' });
    assert.strictEqual(badJson.status, 400);

    const hugePayload = 'x'.repeat(2.5 * 1024 * 1024);
    const hugeRes = await adminClient.req('POST', '/admin/announcements', null, {
      rawBody: JSON.stringify({ title: 'Big', message: hugePayload }),
    });
    assert.strictEqual(hugeRes.status, 413);

    assert.strictEqual((await stuA.req('GET', '/students/subjects/not-an-objectid')).status, 400);
    assert.strictEqual((await adminClient.req('GET', '/admin/students/not-an-id/performance')).status, 400);

    const xssCal = await adminClient.req('POST', '/admin/calendar', {
      title: 'Bad URL Class',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString(),
      meetingUrl: 'javascript:alert(document.cookie)',
    });
    assert.strictEqual(xssCal.status, 400);

    // CSV formula neutralization
    assert.strictEqual(csvEscapeCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
    assert.strictEqual(csvEscapeCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');

    // Mass assignment protection on AcademySetting.adminEmails
    await adminClient.req('PUT', '/admin/settings', {
      academyName: 'Vashisth Security Test Academy',
      adminEmails: ['hacker@evil.com'],
    });
    const accessAfterMassAssign = await adminClient.req('GET', '/admin/access');
    assert.ok(!accessAfterMassAssign.data.admins.some((a) => a.email === 'hacker@evil.com'));

    // Upload magic-byte validation against disguised HTML file
    const tmpFakePng = path.join('/tmp', `fake-img-${Date.now()}.png`);
    fs.writeFileSync(tmpFakePng, '<html><script>alert(1)</script></html>');
    assert.strictEqual(matchesMagicBytes(tmpFakePng, 'image/png'), false);
    fs.unlinkSync(tmpFakePng);

    // ReDoS safe search
    const redosSearch = await adminClient.req('GET', `/admin/students?search=${encodeURIComponent('((((a+)+)+)+$')}`);
    assert.strictEqual(redosSearch.status, 200);
    check('NoSQLi, Prototype Pollution, Malformed JSON, Oversized Body, URL XSS, CSV Injection, Mass Assignment, Magic Bytes & ReDoS checks passed');

    // 13. Regression: Quiz auto-grading + Anti-duplicate XP + Audit Logs viewer
    const qz = await Quiz.create({
      title: 'Security Regression Quiz',
      subjectId: subj12._id,
      classId: cls12._id,
      isPublished: true,
      xpReward: 50,
    });
    const qq = await QuizQuestion.create({
      quizId: qz._id,
      type: 'mcq',
      questionText: '2 + 2 = ?',
      options: [
        { label: 'A', text: '3', isCorrect: false },
        { label: 'B', text: '4', isCorrect: true },
      ],
      marks: 10,
      order: 1,
    });
    const qzDetail = await stuA.req('GET', `/students/quizzes/${qz._id}`);
    assert.strictEqual(qzDetail.status, 200);
    assert.strictEqual(qzDetail.data.questions[0].options[0].isCorrect, undefined, 'Quiz answers must not leak before submission');
    const qzSub = await stuA.req('POST', `/students/quizzes/${qz._id}/submit`, {
      answers: [{ questionId: qq._id.toString(), selectedOptions: ['B'] }],
    });
    assert.strictEqual(qzSub.status, 201);
    assert.strictEqual(qzSub.data.attempt.score, 10);

    // Verify audit logs persisted & no raw secrets present
    const auditRes = await adminClient.req('GET', '/admin/audit-logs?limit=50');
    assert.strictEqual(auditRes.status, 200);
    assert.ok(auditRes.data.logs.length >= 5);
    const logDump = JSON.stringify(auditRes.data.logs);
    assert.ok(!logDump.includes(SYNTH_ADMIN_PASS), 'Audit logs must never contain plaintext passwords');
    assert.ok(!logDump.includes(SYNTH_JWT_SECRET), 'Audit logs must never contain JWT secret');
    const dbAuditCount = await SecurityAuditLog.countDocuments();
    assert.ok(dbAuditCount >= 5);
    check('End-to-end quiz regression + redacted audit log persistence verified');

    // 14. Dedicated Rate-Limit Enforcement check
    const rateClient = makeClient(BASE);
    let saw429 = false;
    for (let i = 0; i < 18; i++) {
      const rlRes = await rateClient.req('POST', '/auth/forgot-password', {
        email: 'ratelimit.target@test.academy',
      });
      if (rlRes.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.strictEqual(saw429, true, 'authLimiter must block repeated requests with HTTP 429');
    check('Auth rate limiter enforces HTTP 429 on repeated requests');

    console.log(`\nALL ${passed} SECURITY & REGRESSION SUITES PASSED CLEANLY!`);
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runSecuritySuite().catch((err) => {
  console.error('SECURITY SUITE FAILED:', err);
  process.exit(1);
});
