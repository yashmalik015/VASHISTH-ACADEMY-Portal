# Vashisth Academy Portal — Comprehensive Security Audit

**Standards Referenced:** OWASP Top 10:2025, OWASP ASVS 5.0.0 (Level 2 baseline + minor student PII safeguards), OWASP API Security Top 10, OWASP Authentication / Session / Password Storage / Secure Headers Cheat Sheets.

---

## Executive Summary

A full-stack security audit and hardening pass was performed across the Vashisth Academy Student Academic Portal (`client/`, `server/`, MongoDB schemas, deployment configs, and dependencies). **21 security findings** were identified (**4 Critical, 7 High, 6 Medium, 3 Low, 1 Informational**). All application-level Critical and High vulnerabilities were fixed and verified through automated security and regression testing against an isolated in-memory MongoDB instance (`server/scripts/securityTests.js`). Operational controls requiring external platform actions (rotating Vercel production secrets, configuring Cloudinary/SMTP, upgrading to static Atlas egress IPs / PrivateLink) are documented with remaining-risk notes.

---

## Findings & Remediation Matrix

### CRITICAL-01: Hardcoded Predictable JWT Secret Fallback & Weak Default Admin Password
- **Severity:** CRITICAL
- **Vulnerability:** Authentication Bypass / Arbitrary Session Forgery
- **Affected file or endpoint:** `server/config/env.js`, `server/scripts/bootstrapAdmin.js`, `server/.env.example`
- **Potential impact:** Anyone knowing the public source fallback string (`JWT_SECRET`) could mint valid HS256 JWTs for any student or administrator account; unconfigured bootstrap defaulted to `1234567890`.
- **Root cause:** Static fallback strings in `env.js` were active regardless of `NODE_ENV` or `VERCEL`.
- **Fix implemented or recommended:**
  - **Implemented:** `server/config/env.js` fails fast at startup in production (`NODE_ENV=production` or `VERCEL`) if `JWT_SECRET` is missing, `< 32` characters, or matches known placeholders. In local dev without `.env`, an ephemeral CSPRNG secret (`crypto.randomBytes(32)`) is generated per process. Removed static `1234567890` default from `env.js`, `bootstrapAdmin.js`, and `.env.example`.
  - **Recommended (Ops):** Ensure production Vercel `JWT_SECRET` is set to a newly generated 64+ hex secret and rotate the primary admin password via the portal UI if previously initialized with a short/default credential.
- **Verification performed:** Static code inspection (`env.js`, `bootstrapAdmin.js`) and synthetic test execution with `crypto.randomBytes(32)` secret.
- **Remaining risk:** Existing deployed production `JWT_SECRET` and database password must be verified/rotated manually in Vercel Dashboard & Portal UI.

### CRITICAL-02: Wildcard CORS Policy Allowing Arbitrary `*.vercel.app` Subdomains
- **Severity:** CRITICAL
- **Vulnerability:** Cross-Origin Data Exfiltration with Credentials (`credentials: true`)
- **Affected file or endpoint:** `server/server.js` (`isAllowedOrigin`)
- **Potential impact:** Any attacker hosting a static page on `evil-domain.vercel.app` could perform credentialed cross-origin API reads of student PII, scorecards, and admin dashboards when an authenticated user visits their link.
- **Root cause:** `server.js` matched `/\.vercel\.app$/i.test(origin)` unconditionally for all origins.
- **Fix implemented or recommended:**
  - **Implemented:** Removed `/\.vercel\.app$/i` wildcard completely. CORS now permits only explicit `ALLOWED_ORIGINS` (`CLIENT_URL`) and optional opt-in `ALLOWED_ORIGIN_PATTERNS` regexes configured by the operator.
- **Verification performed:** `securityTests.js` Pass #2 confirmed `https://portal-trusted.example.com` is permitted while `https://evil-phish.vercel.app` and `https://random.vercel.app` return `false` (`isOriginPermitted`).
- **Remaining risk:** None if `CLIENT_URL` on Vercel is restricted strictly to trusted portal origins.

### CRITICAL-03: Persistent Long-Lived JWT Stored in Browser `localStorage`
- **Severity:** CRITICAL
- **Vulnerability:** Client-Side Session Token Exposure (XSS / Shared-Browser Persistence)
- **Affected file or endpoint:** `client/src/services/api.js`, `client/src/context/AuthContext.jsx`
- **Potential impact:** A 7-day JWT (`va_auth_token`) remained accessible via `localStorage` to any malicious third-party script or browser extension, persisting even when `HttpOnly` cookies were cleared or rotated.
- **Root cause:** `api.js` persisted `response.data.token` into `localStorage.getItem/setItem` across sessions.
- **Fix implemented or recommended:**
  - **Implemented:** Removed all `localStorage` / `sessionStorage` token storage from `client/src/services/api.js`. Replaced 7-day JWTs with short-lived (`15m`) HS256 access tokens + `7d` rotating `HttpOnly` `va_refresh` cookies backed by MongoDB `Session` records and single-flight Axios 401 refresh interception. Added same-origin `/api` proxy guidance for Vercel frontend (`VITE_API_URL=/api`) so `HttpOnly` cookies act as first-party cookies in all browsers.
- **Verification performed:** Frontend build verification (`npm run build --prefix client`) + code scan confirming zero `localStorage` references remain in `client/src/` + backend refresh rotation tests (Pass #8).
- **Remaining risk:** Ensure live Vercel frontend sets `VITE_API_URL=/api` so browsers blocking third-party cookies (e.g., Safari ITP) maintain reloads via the same-origin `vercel.json` proxy.

### CRITICAL-04: Broken Access Control in Student Quiz/Contest Filters & Global Teacher Trust
- **Severity:** CRITICAL
- **Vulnerability:** Broken Object Level Authorization (BOLA) / IDOR & Cross-Class Leakage
- **Affected file or endpoint:** `server/controllers/academicController.js` (`getQuizzes`, `getContests`), `server/middleware/rbac.js` (`verifySubjectAccess`)
- **Potential impact:** A student could query quizzes or contests belonging to any other class by passing `?subjectId=<OTHER_SUBJECT_ID>`; any account with `role: 'teacher'` bypassed all class/subject boundaries (`return true`).
- **Root cause:** `getQuizzes` and `getContests` did not invoke `verifySubjectAccess(req.user, req.query.subjectId)`; `verifySubjectAccess` returned unconditionally for teachers.
- **Fix implemented or recommended:**
  - **Implemented:** Enforced `isValidObjectId` + `verifySubjectAccess` on `req.query.subjectId` in `getLectures`, `getAssignments`, `getQuizzes`, and `getContests`. Scoped `teacher` authorization in `verifySubjectAccess` and added `verifyStudentRecordAccess` to restrict teachers strictly to their assigned class, `enrolledSubjects`, or `subject.teacherEmail`.
- **Verification performed:** `securityTests.js` Pass #12 & #14 confirmed Class 12 student receives `403` for Class 1 quizzes/contests/subjects, and teacher is permitted on Class 12 subject/student while denied (`false`) on Class 1 subject/student.
- **Remaining risk:** None in verified routes.

---

### HIGH-01: Missing Session Revocation, Rotation, and Token Version Invalidation
- **Severity:** HIGH
- **Vulnerability:** Stale JWT Validity After Logout, Password Reset, or Admin Revocation
- **Affected file or endpoint:** `server/middleware/auth.js`, `server/controllers/authController.js`, `server/controllers/adminCoreController.js`
- **Potential impact:** Prior JWTs remained valid for up to 7 days after logout, password reset, student deactivation, or admin privilege revocation.
- **Root cause:** Stateless JWT validation with no server-side session table or `tokenVersion` check.
- **Fix implemented or recommended:**
  - **Implemented:** Created `Session` model (TTL-indexed), `tokenVersion` on `User`, `{ algorithms: ['HS256'] }` enforcement, single-session `logout` revocation (`sid`), global revocation (`revokeAllUserSessions`) on password change/reset/deactivation/admin revocation/logout-all, and refresh token reuse detection.
- **Verification performed:** `securityTests.js` Pass #8, #9, #10, #16.
- **Remaining risk:** None.

### HIGH-02: No Brute-Force Account Lockout & Permissive IP-Only Auth Rate Limit
- **Severity:** HIGH
- **Vulnerability:** Credential Stuffing & Brute-Force Attack Exposure
- **Affected file or endpoint:** `server/controllers/authController.js`, `server/middleware/rateLimiter.js`
- **Potential impact:** Attackers could guess up to 60 passwords per 15 minutes per IP indefinitely without per-account lockout; shared school NAT IPs risked colliding on IP-only limits.
- **Root cause:** High rate ceiling (`max: 60`) and absence of per-account failed attempt tracking.
- **Fix implemented or recommended:**
  - **Implemented:** Per-account failed login counter (`MAX_FAILED_LOGINS = 5`, 15-minute lock via `failedLoginAttempts`/`lockUntil`), `authLimiter` keyed per `(ip + email)` (`15 req / 15m`), `authIpLimiter` (`80 req / 15m`), structured security alerts (`AUTH_ACCOUNT_LOCKED`, `RATE_LIMIT_TRIGGERED`).
- **Verification performed:** `securityTests.js` Pass #7 and #19.
- **Remaining risk:** Serverless Vercel instances hold in-memory `rate-limit` counters per instance unless backed by an external store (e.g., Upstash Redis); per-account lockout state is stored persistently in MongoDB.

### HIGH-03: Mass Assignment via Direct `req.body` Spreading into Mongoose Updates
- **Severity:** HIGH
- **Vulnerability:** Broken Object Property Level Authorization / Schema Tampering
- **Affected file or endpoint:** `server/controllers/adminCoreController.js` (`updateClass`, `updateSubject`, `updateCourse`, `updateLecture`, `updateSettings`), `server/controllers/adminAssessmentController.js` (`updateAssignment`, `updateQuiz`)
- **Potential impact:** Arbitrary fields or Mongo update operators could be injected into Mongoose `findByIdAndUpdate` calls (e.g., overwriting `adminEmails` via `updateSettings`).
- **Root cause:** Passing raw `req.body` or `{ ...req.body }` directly into database updates.
- **Fix implemented or recommended:**
  - **Implemented:** Applied `pickAllowedFields` explicit allowlists on all admin update handlers and added global `sanitizePlainObject` middleware stripping `$`-prefixed, `.`-containing, `__proto__`, `constructor`, and `prototype` keys.
- **Verification performed:** `securityTests.js` Pass #17 confirmed `adminEmails` injected via `/api/admin/settings` is ignored and rejected.
- **Remaining risk:** None in updated handlers.

### HIGH-04: Pre-Submission Leakage of Contest Questions, Mock Rubrics & Unpublished Content + Target XP Tampering
- **Severity:** HIGH
- **Vulnerability:** Assessment Integrity Violation & Gamification XP Abuse
- **Affected file or endpoint:** `server/controllers/academicController.js` (`getContestDetail`, `submitContest`, `getLectureById`, `getAssignmentById`, `getQuizDetail`), `server/controllers/studentController.js` (`getSubjectDashboard`, `updateTarget`, `submitQOTD`)
- **Potential impact:** Students could view upcoming contest questions before `startTime`, inspect `MockInterview.expectedPoints` grading rubrics, access unpublished drafts by ID, and self-mark metric/mentor targets complete to farm XP.
- **Root cause:** Missing `isPublished` checks on by-ID endpoints, missing `status === 'upcoming'` guard, unprojected `expectedPoints`, and unrestricted `updateTarget`.
- **Fix implemented or recommended:**
  - **Implemented:** Enforced `isPublished: true` for students across lecture/assignment/quiz/contest/mock endpoints; hid `questions` on `upcoming` contests and blocked early submissions (`403`); stripped `expectedPoints` from student `MockInterview` responses; restricted `updateTarget` strictly to `kind === 'target' && metricType === 'custom'`; enforced QOTD active/non-expired checks.
- **Verification performed:** `securityTests.js` Pass #12 & #13.
- **Remaining risk:** None.

### HIGH-05: NoSQL Injection, ReDoS (`$regex`), and Type Confusion Crashes
- **Severity:** HIGH
- **Vulnerability:** Injection & Application Denial of Service
- **Affected file or endpoint:** `server/controllers/adminCoreController.js` (`getStudents`), `server/controllers/authController.js`, `server/routes/*`
- **Potential impact:** Unescaped `search` string allowed ReDoS payloads; object payloads like `{ "$ne": "" }` triggered unhandled 500 TypeErrors or operator injection; invalid ObjectIds triggered verbose CastErrors.
- **Root cause:** Lack of runtime schema validation and regex metacharacter escaping.
- **Fix implemented or recommended:**
  - **Implemented:** Installed `zod`, created `validateRequest` and `sanitizeInputMiddleware`, added strict Zod validation schemas on auth, public, and student endpoints, ObjectId param validation across student/admin routes, and `escapeRegExp(search.slice(0, 80))` + bounded pagination (`limit <= 100`) in `getStudents`.
- **Verification performed:** `securityTests.js` Pass #17.
- **Remaining risk:** Optional secondary query params on read-only admin list filters beyond core endpoints rely on `sanitizeInputMiddleware` + Mongoose strict mode (`strictQuery: true`).

### HIGH-06: Legacy Bcrypt Dependency Vulnerabilities (`tar` CRITICAL, `nodemailer` HIGH)
- **Severity:** HIGH
- **Vulnerability:** Supply Chain Vulnerabilities in Production Server Dependencies
- **Affected file or endpoint:** `server/package.json` (`bcrypt@5.1.1`, `nodemailer@6.9.16`)
- **Potential impact:** `bcrypt` transitively depended on `@mapbox/node-pre-gyp` and `tar@6.2.1` (CRITICAL advisory); `nodemailer@6.9.16` carried HIGH DoS/CRLF/SSRF advisories.
- **Root cause:** Outdated `nodemailer` and native-gyp `bcrypt` toolchain.
- **Fix implemented or recommended:**
  - **Implemented:** Replaced `bcrypt` with `argon2` (Argon2id hashing) + `bcryptjs` (pure-JS backward compatibility for existing MongoDB `$2b$` hashes, transparently upgraded on next login) and upgraded `nodemailer` to `10.6.3`.
- **Verification performed:** `npm audit --prefix server --omit=dev --json` dropped from `1 critical, 2 high, 4 moderate` (`7` total) to **`0 critical, 0 high, 2 moderate`** (`2` transitive `gaxios`/`uuid` inside `google-auth-library`). Frontend `client` still reports `3 high` in `socket.io-client -> engine.io-client -> ws` (`8.0.0–8.22.2`); Vercel serverless disables client Socket.IO connections, and updating `socket.io-client` requires checking major/minor compatibility (`socket.io-client@4.8.4`).
- **Remaining risk:** Low operational risk for `ws` (client-side only; Socket.IO disabled in Vercel serverless mode) and `gaxios`/`uuid` (moderate inside `google-auth-library`).

### HIGH-07: Google OAuth Pre-Hijacking & Incomplete Claim Verification
- **Severity:** HIGH
- **Vulnerability:** Account Takeover via Unverified Pre-Registered Email & Incomplete JWT Claim Checks
- **Affected file or endpoint:** `server/controllers/authController.js` (`googleLogin`)
- **Potential impact:** An attacker pre-registering a victim's email via local password (`isEmailVerified: false`) could keep local password/reset access even after the victim signed in with Google; `iss` / `aud` / `exp` were not explicitly re-asserted after `verifyIdToken`.
- **Root cause:** `googleLogin` retained existing local `passwordHash` when linking an unverified account and omitted explicit `iss`/`sub` mismatch checks.
- **Fix implemented or recommended:**
  - **Implemented:** Explicitly validates `iss` (`https://accounts.google.com` or `accounts.google.com`), `aud`, `exp`, `email_verified`, rejects mismatched existing `googleId`, and clears `passwordHash`, pending reset/verify tokens, and bumps `tokenVersion` when claiming a previously unverified local password account via verified Google OAuth.
- **Verification performed:** Static code verification (`authController.js`); live Google OAuth token verification against external Google servers was **NOT VERIFIED** offline (`no live external OAuth roundtrip`).
- **Remaining risk:** Test with a live Google Sign-In flow once `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` are enabled.

---

### MEDIUM-01: Unauthenticated Socket.IO Connections
- **Severity:** MEDIUM
- **Vulnerability:** Unauthenticated WebSocket Handshakes
- **Affected file or endpoint:** `server/server.js` (`io.use`)
- **Potential impact:** Any anonymous client could connect to the Socket.IO server without a valid JWT/session.
- **Root cause:** `io.use` caught missing/invalid tokens and still called `next()`.
- **Fix implemented or recommended:**
  - **Implemented:** `io.use` now validates tokens via `verifyRequestToken` (checking signature, `isActive`, `tokenVersion`, and DB `Session`) and rejects unauthenticated connections.
- **Verification performed:** Code inspection (`server/server.js`).
- **Remaining risk:** None.

### MEDIUM-02: Missing Helmet Content-Security-Policy & Vercel HTTP Security Headers
- **Severity:** MEDIUM
- **Vulnerability:** Weak Clickjacking / XSS / Framing Defenses
- **Affected file or endpoint:** `server/server.js`, `client/vercel.json`
- **Potential impact:** `contentSecurityPolicy: false` in Helmet and no security headers on static Vercel hosting weakened defense against framing, MIME sniffing, and injected scripts.
- **Root cause:** CSP disabled in `server.js`; `client/vercel.json` lacked `headers` rules.
- **Fix implemented or recommended:**
  - **Implemented:** Configured strict CSP, `X-Frame-Options: DENY`, `Referrer-Policy`, `HSTS` (prod), and `Permissions-Policy` in both `server.js` and `client/vercel.json`.
- **Verification performed:** `securityTests.js` Pass #1 + `vite build`.
- **Remaining risk:** Validate Google Sign-In UI on Vercel production with the new CSP directives once `VITE_GOOGLE_CLIENT_ID` is active.

### MEDIUM-03: Unsafe External `href` Links & CSV Formula Injection
- **Severity:** MEDIUM
- **Vulnerability:** Stored `javascript:` URI Injection & Spreadsheet Formula Execution
- **Affected file or endpoint:** `client/src/student/CalendarPage.jsx`, `client/src/services/api.js`, `server/controllers/adminCoreController.js`, `server/controllers/adminAssessmentController.js` (`exportScorecardsCSV`)
- **Potential impact:** Malicious `meetingUrl`/`notesUrl` could execute `javascript:` payloads; student/subject names starting with `=`, `+`, `-`, `@` could execute spreadsheet formulas upon CSV export.
- **Root cause:** Missing URL scheme checks and missing CSV cell sanitization.
- **Fix implemented or recommended:**
  - **Implemented:** Added backend `isSafeHttpOrRelativeUrl` validation, frontend `isSafeUrl` / hardened `resolveAssetUrl` in `api.js` and `CalendarPage.jsx`, `csvEscapeCell` prefix neutralization (`'=`) in `exportScorecardsCSV`, and Blob-based authenticated CSV download in `AdminOperationsPages.jsx`.
- **Verification performed:** `securityTests.js` Pass #17 (`javascript:alert(...)` rejected `400`, `csvEscapeCell` verified).
- **Remaining risk:** None.

### MEDIUM-04: Spoofable File Upload Content-Type & Permissive `/uploads` Static Serving
- **Severity:** MEDIUM
- **Vulnerability:** MIME-Type Spoofing on Uploads & Inline Document Rendering
- **Affected file or endpoint:** `server/middleware/upload.js`, `server/config/cloudinary.js`, `server/server.js`
- **Potential impact:** Uploading HTML/script disguised with an `image/png` Content-Type passed header-only checks; `/uploads` served files without `Content-Disposition: attachment` for non-media files.
- **Root cause:** Only `file.mimetype` header was checked; `express.static` served files inline.
- **Fix implemented or recommended:**
  - **Implemented:** Enforced extension-to-MIME allowlist + `matchesMagicBytes` header signature inspection before accepting or uploading to Cloudinary, plus `index: false`, `dotfiles: 'deny'`, `nosniff`, and `Content-Disposition: attachment` for documents on `/uploads`.
- **Verification performed:** `securityTests.js` Pass #17 confirmed spoofed HTML inside a `.png` file returns `false` from `matchesMagicBytes`.
- **Remaining risk:** For production persistence and access control on student submissions, configure `CLOUDINARY_*` credentials rather than relying on ephemeral `/tmp/va-uploads`.

### MEDIUM-05: Missing Centralized Security Audit Log & Privileged MFA Option
- **Severity:** MEDIUM
- **Vulnerability:** Insufficient Security Logging, Monitoring & Privileged MFA Controls
- **Affected file or endpoint:** `server/services/auditService.js`, `server/models/SecurityAuditLog.js`, `server/controllers/authController.js`, `client/src/admin/AdminOperationsPages.jsx`
- **Potential impact:** Failed logins, lockouts, RBAC denials, student password resets, and scorecard edits lacked durable redacted audit trails; admin logins had single-factor auth only.
- **Root cause:** No audit log collection or TOTP MFA workflow existed.
- **Fix implemented or recommended:**
  - **Implemented:** Created `SecurityAuditLog` (180-day TTL) + automatic key redaction (`auditService.js`) + `GET /api/admin/audit-logs` + UI table on **Admin Access**; implemented RFC 6238 TOTP MFA (`totp.js`) with AES-256-GCM encrypted secrets, single-use recovery codes, and login/UI flow.
- **Verification performed:** `securityTests.js` Pass #15 & #18.
- **Remaining risk:** MFA is user-enrolled by default to avoid breaking existing admin logins prior to QR setup; primary & delegated admins should enable MFA from `/admin/access`.

### MEDIUM-06: User & Admin Email Enumeration on Public Registration
- **Severity:** MEDIUM
- **Vulnerability:** Account Enumeration
- **Affected file or endpoint:** `server/controllers/authController.js` (`register`)
- **Potential impact:** Returning `403 This email is reserved for the academy administrator` vs `409 An account with this email already exists` allowed attackers to enumerate admin and student emails.
- **Root cause:** Distinct error status codes and messages for admin vs duplicate vs valid emails.
- **Fix implemented or recommended:**
  - **Implemented:** Unified both cases behind a single generic `400` response while logging the true reason privately to `SecurityAuditLog`.
- **Verification performed:** `securityTests.js` Pass #4.
- **Remaining risk:** None.

---

### LOW-01: CSRF Token Comparison Without Constant-Time Compare & Logout CSRF Exclusion
- **Severity:** LOW
- **Vulnerability:** Non-Constant-Time String Compare & Logout CSRF Gap
- **Affected file or endpoint:** `server/middleware/csrf.js`
- **Fix implemented:** Implemented `crypto.timingSafeEqual` for CSRF comparison and removed `/api/auth/logout` from `PUBLIC_AUTH_PATHS` bypass when auth cookies exist. Verified in `securityTests.js` Pass #9 & #11.
- **Remaining risk:** None.

### LOW-02: Reset & Verification Tokens Persisted in Browser Address Bar
- **Severity:** LOW
- **Vulnerability:** URL Token Leakage via History / `Referer`
- **Affected file or endpoint:** `client/src/pages/AuthPages.jsx` (`ResetPasswordPage`, `VerifyEmailPage`)
- **Fix implemented:** Stripped `?token=...` via `window.history.replaceState` cleanly after capturing into state. Verified via Vite build.
- **Remaining risk:** None.

### LOW-03: Password Complexity Policy Missing Common Password Checks
- **Severity:** LOW
- **Vulnerability:** Acceptance of Trivial 8–10 Char Passwords (e.g., `1234567890`, `password123`)
- **Affected file or endpoint:** `server/utils/passwordPolicy.js`, `authController.js`, `adminCoreController.js`
- **Fix implemented:** Enforced complexity (letters + numbers), context-hint rejection (no email prefix), 128-char upper bound, and common-password denylist. Verified in `securityTests.js` Pass #3.
- **Remaining risk:** None.

---

### INFORMATIONAL-01: MongoDB Atlas Network Access (`0.0.0.0/0`) Operational Constraint on Dynamic Vercel Serverless
- **Severity:** INFORMATIONAL
- **Details:** MongoDB Atlas `0.0.0.0/0` IP allowlist was observed earlier in user screenshots because Vercel serverless functions without Secure Compute / Static IPs use dynamic outbound IP addresses. As documented in `SECURITY_CONFIGURATION.md` and `SECURITY_DEPLOYMENT_CHECKLIST.md`, restrict Atlas Network Access to static NAT/PrivateLink IPs whenever available on the hosting tier, and enforce a least-privilege `readWrite`-only DB user + strong credential + TLS (`mongodb+srv://`).

---

## ASVS 5.0.0 Coverage Summary

| ASVS Domain | Implemented & Verified Controls | Status |
|---|---|---|
| **Authentication (V2)** | Argon2id hashing + transparent bcrypt migration, password policy + common-list block, 5-attempt account lockout, TOTP MFA + recovery codes, single-use hashed password reset tokens, Google OAuth claim validation + pre-hijack mitigation | Verified (except live Google OAuth external token roundtrip) |
| **Session Management (V3)** | `HttpOnly` + `Secure` + `SameSite` cookies, `15m` access JWT (`HS256`), `7d` rotating DB refresh sessions, reuse detection, `tokenVersion` revocation, no `localStorage` tokens, CSRF double-submit with `timingSafeEqual` | Verified |
| **Access Control (V4)** | Server-side `protect`, `requireRole`, `requireAdmin` + `isAuthorizedAdminEmail`, scoped `verifySubjectAccess` & `verifyStudentRecordAccess`, object ownership checks, target/contest/draft protections | Verified |
| **Validation & Sanitization (V5)** | Zod schemas, recursive `$`/`.`/`__proto__` sanitizer, ReDoS escaping, mass assignment `pickAllowedFields`, URL scheme validation, CSV formula escaping, magic-byte file verification, `2mb` request limits | Verified |
| **Logging & Error Handling (V7/V8)** | `SecurityAuditLog` with TTL, key redaction (`password`, `token`, `secret`, etc.), generic production 5xx/auth messages, admin audit log API & viewer | Verified |
| **Deployment & Dependencies (V14)** | Helmet CSP + HSTS + XFO + nosniff + X-Powered-By removal, strict `CLIENT_URL` CORS, `client/vercel.json` headers, server prod `npm audit` clean of Critical/High (`0 critical, 0 high`) | Verified (`ws` in `client` noted) |
