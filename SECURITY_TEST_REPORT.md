# Security & Regression Test Report

**Test Suite:** `npm run test:security --prefix server` (`server/scripts/securityTests.js`)  
**Environment:** Isolated `MongoMemoryServer` (`vashisth_security_suite`) + live Express HTTP server bound on `127.0.0.1` (ephemeral port). Zero production Atlas data touched; all test users & academic items are synthetic.

---

## 1. Automated Security & Regression Test Results

**Command:** `npm run test:security --prefix server`  
**Exit Code:** `0` (`ALL 19 SECURITY & REGRESSION SUITES PASSED CLEANLY!`)

| # | Test Suite | Scope Covered | Result |
|---|---|---|---|
| 1 | **Security Headers** | Verified Helmet sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`, and suppresses `X-Powered-By`. | PASS |
| 2 | **CORS Strict Origin Allowlist** | Verified `CLIENT_URL` permitted (`true`); `https://evil-phish.vercel.app` and `https://random.vercel.app` rejected (`false`). | PASS |
| 3 | **Argon2id, Password Policy & Role Forgery** | Weak password (`password123`) rejected `400`; registration with forged `role: 'admin'` forced to `student`; stored hash uses `$argon2id$` and is omitted from API JSON. | PASS |
| 4 | **Registration Email Enumeration** | Duplicate student email and authorized admin email return identical `400` generic message (blocked event logged privately). | PASS |
| 5 | **Password Recovery Enumeration** | `POST /auth/forgot-password` returns identical `200` message for existing vs non-existent emails. | PASS |
| 6 | **Transparent Legacy Bcrypt Migration** | Legacy `$2b$` user logs in cleanly and is automatically rehashed to `$argon2id$` in MongoDB. | PASS |
| 7 | **Brute-Force Account Lockout** | 5 consecutive failed logins trigger HTTP `429` account lockout even on subsequent valid password attempt + `AUTH_ACCOUNT_LOCKED` alert. | PASS |
| 8 | **Refresh Rotation & Reuse Detection** | Rotating `va_refresh` invalidates prior refresh token; replaying old token triggers `AUTH_REFRESH_REUSE_DETECTED` and invalidates ALL user sessions (`401`). | PASS |
| 9 | **Session Logout Revocation** | `POST /auth/logout` immediately revokes the session so replaying the previously valid Bearer JWT returns `401`. | PASS |
| 10 | **Single-Use Password Reset Token** | Password reset succeeds once (`200`), updates hash, rotates session, and rejects second replay of same token (`400`). | PASS |
| 11 | **CSRF Double-Submit Protection** | Cookie-authenticated `POST /students/targets` missing `X-CSRF-Token` fails with `403`. | PASS |
| 12 | **BOLA, BFLA, Cross-Class & XP Exploit Defense** | Unauthenticated `/students/dashboard` -> `401`; student `/admin/*` -> `403`; Class 12 student querying Class 1 subject/quizzes/contests -> `403`; cross-student target tamper -> `404`; metric target manual XP tamper -> `403`. | PASS |
| 13 | **Unpublished, Upcoming & Rubric Leakage** | Unpublished lecture -> `404`; upcoming contest `questions` array empty & submission blocked `403`; `MockInterview.expectedPoints` omitted from student response. | PASS |
| 14 | **Teacher Scoping Enforcement** | Teacher scoped to Class 12 Math allowed on Class 12 subject & student, denied (`false`) on Class 1 subject & student, and blocked (`403`) on `/admin/dashboard`. | PASS |
| 15 | **Admin TOTP MFA (RFC 6238)** | Admin MFA setup/verify succeeds; subsequent login without code returns `403 { mfaRequired: true }`; login with valid 6-digit TOTP succeeds (`200`). | PASS |
| 16 | **Delegated Admin Grant & Immediate Revocation** | Admin grant succeeds (`201`), delegated admin enters `/admin/dashboard` (`200`), self/primary revocation blocked (`400`/`403`), revocation immediately invalidates delegated admin session. | PASS |
| 17 | **Input Validation, Injection & Upload Defense** | NoSQL operator login (`$ne`/`$gt`) -> `400`; prototype pollution (`__proto__`) & `$`/`.` stripped; malformed JSON -> `400`; >2MB body -> `413`; invalid ObjectId -> `400`; `javascript:` meetingUrl -> `400`; `csvEscapeCell` neutralizes formulas; mass assignment on `adminEmails` ignored; spoofed HTML-in-PNG fails `matchesMagicBytes`; ReDoS regex search returns `200`. | PASS |
| 18 | **Functional Regression & Redacted Audit Logs** | Public landing returns Classes 1–12; quiz hides `isCorrect` pre-submit and grades `10/10` on submit; `/admin/audit-logs` returns persisted events with zero password/JWT secret leakage. | PASS |
| 19 | **Rate Limiter Enforcement** | Repeated requests to `/auth/forgot-password` trigger HTTP `429` and `RATE_LIMIT_TRIGGERED` alert. | PASS |

---

## 2. Frontend Build & Dependency Audit Verification

- **Frontend Production Build (`npm run build --prefix client`)**:
  - Result: **PASS** (`2538 modules transformed`, `built in 1.81s`, exit code `0`).
- **Backend Production Dependencies (`npm audit --prefix server --omit=dev --json`)**:
  - Before fixes: `7` total (`1 critical` `tar`, `2 high` `@mapbox/node-pre-gyp`/`nodemailer`, `4 moderate`).
  - After fixes: **`2` total (`0 critical, 0 high, 2 moderate`)** — remaining `moderate` entries are transitive `gaxios` / `uuid` inside `google-auth-library`.
- **Frontend Dependencies (`npm audit --prefix client --json`)**:
  - Result: `3 high` (`ws` / `engine.io-client` inside `socket.io-client@4.8.1`). Note: `socket.io-client` WebSocket transport is automatically bypassed on Vercel production; upgrading/monitoring `socket.io-client` when upstream `ws` dependency updates is recommended.

---

## 3. Not Verified / Manual Operational Items

- **Live External Google OAuth Token Roundtrip:** **NOT VERIFIED** — external Google Sign-In ID token verification requires an interactive browser OAuth token against live `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` credentials.
- **Production Vercel / MongoDB Atlas Live Smoke Test:** Changes were verified locally against an isolated in-memory MongoDB instance and production Vite bundle; live Atlas data and live Vercel deployment were not modified during testing in accordance with non-destructive rules.
