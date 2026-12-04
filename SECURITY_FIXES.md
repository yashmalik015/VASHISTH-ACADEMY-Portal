# Security Fixes & Changed Files Registry

All security enhancements implemented across the Vashisth Academy Portal while preserving existing UI, student/admin workflows, and MongoDB schema compatibility.

## New Security Modules Created

| File | Purpose |
|---|---|
| `server/models/Session.js` | DB-backed rotating refresh sessions (`sessionId`, SHA-256 `refreshTokenHash`, `tokenVersion`, IP hash, user agent, TTL `expiresAt` cleanup). |
| `server/models/SecurityAuditLog.js` | Persistent audit log schema with 180-day TTL for authentication, RBAC, rate-limit, and admin events. |
| `server/services/auditService.js` | Structured security event logger with automatic secret/PII redaction and console alerting for `high`/`critical` events. |
| `server/utils/passwordPolicy.js` | Enforces 8–128 char length, letter+digit complexity, context-hint exclusions, and common weak-password denylist. |
| `server/utils/totp.js` | Zero-dependency RFC 6238 TOTP generator/verifier (`timingSafeEqual`) + AES-256-GCM at-rest secret encryption. |
| `server/utils/sanitize.js` | Recursive prototype/NoSQL operator sanitizer, `escapeRegExp`, `pickAllowedFields`, `isValidObjectId`, `isSafeHttpOrRelativeUrl`, and `csvEscapeCell`. |
| `server/middleware/validate.js` | Global `sanitizeInputMiddleware` + Zod request validation middleware (`validateRequest`, `objectIdString`). |
| `server/scripts/securityTests.js` | Automated 19-suite security & functional regression test runner against isolated in-memory MongoDB. |

---

## Modified Files

### Backend Configuration & Entrypoint
- **`server/package.json`**: Replaced `bcrypt` with `argon2` + `bcryptjs`; installed `zod`; upgraded `nodemailer` to `^10.6.3`; added `test:security` script.
- **`server/config/env.js`**: Enforced fail-fast `JWT_SECRET` (32+ chars, non-placeholder) in production, ephemeral dev CSPRNG fallback when unset, removed `'1234567890'` hardcoded admin fallback, added `ACCESS_TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_DAYS`, `MFA_ENCRYPTION_KEY`, `ALLOWED_ORIGIN_PATTERNS`.
- **`server/server.js`**: Removed wildcard `/\.vercel\.app$/i` CORS rule, hardened Helmet CSP/HSTS/XFO/ReferrerPolicy, enabled `sanitizeInputMiddleware`, enforced authenticated Socket.IO handshakes via `verifyRequestToken`, added HTTP server timeouts (`requestTimeout`, `headersTimeout`), and added `nosniff` + `Content-Disposition: attachment` for uploaded docs.
- **`server/config/cloudinary.js`**: Validated uploaded file magic bytes before persisting to Cloudinary or local storage.
- **`server/scripts/bootstrapAdmin.js`**: Removed static `'1234567890'` fallback; enforces `ADMIN_INITIAL_PASSWORD` in production when creating initial admin and uses Argon2id hashing.
- **`server/.env.example`**: Cleared placeholder weak credentials and documented new security variables.

### Models & Middleware
- **`server/models/User.js`**: Upgraded `hashPassword` to **Argon2id**, added legacy bcrypt verification + `needsPasswordRehash()`, `tokenVersion`, `passwordChangedAt`, `failedLoginAttempts`, `lockUntil`, `mfaEnabled`, encrypted `mfaSecret`, and `mfaRecoveryHashes`.
- **`server/middleware/auth.js`**: Implemented short-lived `15m` HS256 JWTs + rotating `7d` DB-backed refresh cookies (`va_refresh`), `{ algorithms: ['HS256'] }` verification, `tokenVersion` + active `Session` enforcement, `revokeSessionById`, and `revokeAllUserSessions`.
- **`server/middleware/csrf.js`**: Switched CSRF comparison to `crypto.timingSafeEqual` and enforced CSRF verification when `va_token` or `va_refresh` cookies are present (including `/logout`).
- **`server/middleware/rbac.js`**: Scoped `teacher` access cleanly in `verifySubjectAccess`, added `verifyStudentRecordAccess`, validated ObjectId format, and logged `RBAC_ACCESS_DENIED` events.
- **`server/middleware/rateLimiter.js`**: Tightened `authLimiter` (15 attempts / 15m per IP+email) + `authIpLimiter` (80 / 15m per IP) + `refreshLimiter` + `RATE_LIMIT_TRIGGERED` audit logging.
- **`server/middleware/upload.js`**: Added extension-to-MIME matching, max file count (`5`), and `matchesMagicBytes` binary file header verification.
- **`server/middleware/errorHandler.js`**: Mapped malformed JSON (`400`), oversized bodies (`413`), and CORS failures (`403`) cleanly without leaking internal stack details in production.

### Routes & Controllers
- **`server/routes/authRoutes.js`**: Added Zod request validation, `/refresh`, `/logout-all`, and `/mfa/setup`, `/mfa/verify`, `/mfa/disable` routes.
- **`server/routes/publicRoutes.js`**: Added strict `idOrSlug` param validation.
- **`server/routes/studentRoutes.js`**: Enforced `requireRole('student', 'teacher', 'admin')` + ObjectId param & Zod body validation across targets, requests, QOTD, bookmarks, lectures, quizzes, contests, and mock interviews.
- **`server/routes/adminRoutes.js`**: Added ObjectId param validation across `:id` and `:submissionId` routes and registered `GET /api/admin/audit-logs`.
- **`server/controllers/authController.js`**: Implemented account lockout (5 attempts), Argon2id transparent upgrade on login, MFA challenge & setup/disable, Google OAuth explicit `iss`/`aud`/`exp`/`sub` checks & unverified-account pre-hijack protection, refresh token rotation with reuse detection, session invalidation on password change/reset, and enumeration-resistant responses.
- **`server/controllers/academicController.js`**: Enforced `verifySubjectAccess` on `getQuizzes` & `getContests`, enforced `isPublished: true` for students across by-ID reads/submissions, hid upcoming contest questions before `startTime` & blocked early submission, clamped `watchedSeconds`, and added safe `JSON.parse` handling in `submitAssignment`.
- **`server/controllers/studentController.js`**: Stripped `expectedPoints` from student `MockInterview` questions, blocked manual `updateTarget` manipulation on metric/mentor targets, checked `verifySubjectAccess` on `createTarget`/`createRequest`, validated `getLeaderboard` `classId`, and enforced `isActive`/`expiresAt` on `submitQOTD` & `isPublished` on `submitMockInterview`.
- **`server/controllers/adminCoreController.js`**: Fixed ReDoS via `escapeRegExp` & bounded pagination in `getStudents`, excluded sensitive fields from student queries, fixed mass assignment in `updateClass`/`updateSubject`/`updateCourse`/`updateLecture`/`updateSettings`, added password policy + session revocation on `resetStudentPassword`/`revokeAdminAccess`, validated meeting/asset URLs, added `getAuditLogs`, and logged sensitive admin operations.
- **`server/controllers/adminAssessmentController.js`**: Fixed mass assignment in `updateAssignment`/`updateQuiz`, added safe `JSON.parse` in `createAssignment`, applied `csvEscapeCell` CSV formula neutralization in `exportScorecardsCSV`, and added audit logging on scorecard actions.

### Frontend & Vercel Hosting
- **`client/vercel.json`**: Added HTTP security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- **`client/src/services/api.js`**: Removed all `localStorage` token persistence, added single-flight `401` token refresh via `/auth/refresh`, and added `isSafeUrl` / hardened `resolveAssetUrl`.
- **`client/src/context/AuthContext.jsx`**: Added MFA parameter pass-through in `login` and clean CSRF/token memory cleanup on `logout`.
- **`client/src/pages/AuthPages.jsx`**: Added inline TOTP MFA input step when challenged at login, updated password hint text, and stripped `?token=` query params cleanly from browser history in `ResetPasswordPage` & `VerifyEmailPage`.
- **`client/src/student/CalendarPage.jsx`**: Validated `meetingUrl` and `notesUrl` with `isSafeUrl` / `resolveAssetUrl` + `rel="noreferrer noopener"`.
- **`client/src/admin/AdminOperationsPages.jsx`**: Converted CSV export to authenticated Blob download and added **Two-Factor Authentication (MFA)** management + **Recent Security & Audit Events** viewer to `AdminAccessPage`.
