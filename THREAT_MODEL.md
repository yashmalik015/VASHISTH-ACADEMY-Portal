# Vashisth Academy Student Portal — Threat Model

## 1. System Overview & Assets

The Vashisth Academy Portal is a full-stack academic Learning Management System (Classes 1–12) built with React (Vite), Node.js/Express, Socket.IO, and MongoDB Atlas, deployed across separate frontend and backend Vercel projects.

### Critical Assets
| Asset Category | Examples | Confidentiality | Integrity | Availability |
|---|---|---|---|---|
| **Student PII & Minor Data** | Full names, emails, phone numbers, residential addresses, guardian names & phone numbers (`User`, `StudentProfile`) | High | High | Medium |
| **Academic & Exam Records** | Published & provisional scorecards, component marks, GPA, attendance, assignment submissions, mock interviews | High | Critical | High |
| **Assessment Answer Keys** | Quiz `isCorrect` / `correctTextAnswer`, Contest `isCorrect`, Mock Interview `expectedPoints`, QOTD answers | Critical (pre-submission) | Critical | High |
| **Authentication Credentials** | Password hashes (`User.passwordHash`), reset/verification hashes, TOTP MFA secrets (`mfaSecret`), JWT signing secret, active refresh `Session` records | Critical | Critical | High |
| **Privileged Controls** | Primary & delegated admin allowlist (`ADMIN_EMAIL`, `AcademySetting.adminEmails`), grading/publishing endpoints, `SecurityAuditLog` | Critical | Critical | High |
| **Uploaded Educational Artifacts** | Student submission PDFs/code/images, lecture notes, branding assets (`Cloudinary` / `/uploads`) | Medium–High | High | Medium |

---

## 2. Trust Boundaries

1. **TB-1: Public Internet <-> React SPA (Vercel Edge CDN)**
   - Untrusted browsers load static React/Vite bundles; all client-side React code, `VITE_*` variables, routes (`RequireAdmin`), and local inputs are untrusted.
2. **TB-2: Browser <-> Express API Server (`server-gold-alpha-68.vercel.app` / `/api` rewrite)**
   - Crosses network & origin boundaries. Must enforce HTTPS, strict CORS allowlisting, CSRF double-submit protection (`va_csrf`), input validation/sanitization (Zod + recursive `$`/prototype strip), and rate limiting.
3. **TB-3: Express Application Logic <-> RBAC & Object Ownership Layer**
   - Separates unauthenticated visitors, students (Class 1–12 partitioned), teachers (subject/class scoped), delegated admins, and primary owner. Every object read/write must verify ownership (`studentId`, `verifySubjectAccess`).
4. **TB-4: Express Backend <-> MongoDB Atlas**
   - Sensitive academic database accessed over TLS (`mongodb+srv://`). Must use least-privilege DB user, strict projection (`select: false` on secrets), escaped regexes, and allowlisted update fields.
5. **TB-5: Express Backend <-> Third-Party Services (Google OAuth, Cloudinary, SMTP)**
   - Backend independently verifies Google OAuth ID token signatures/claims (`iss`, `aud`, `exp`, `email_verified`) and magic bytes before external media upload.

---

## 3. Threat Scenarios & Implemented Mitigations (STRIDE)

| Category | Threat Scenario | Mitigation Implemented |
|---|---|---|
| **Spoofing** | Forged JWT using weak/default fallback `JWT_SECRET`, or algorithm confusion (`alg: none`). | Fail-fast enforcement of 32+ char `JWT_SECRET` in production (`env.js`); explicit `{ algorithms: ['HS256'] }` verification; DB-backed `Session` + `tokenVersion`. |
| **Spoofing** | Account takeover via pre-created unverified local account claimed later by victim's Google login, or tampered Google token. | Backend verifies `iss`, `aud`, `exp`, `email_verified`, enforces `googleId` `sub` binding, and clears unverified local `passwordHash`/tokens on Google claim (`authController.js`). |
| **Spoofing / Brute Force** | Credential stuffing against student/admin logins or OTP guessing. | Strict rate limiting (`authLimiter`: 20 req / 15 min), 5-attempt account lockout (`15 min`), Argon2id password hashing, optional RFC 6238 TOTP MFA (`totp.js`). |
| **Tampering** | Mass assignment via `PUT /api/admin/settings` (`adminEmails`), `PUT /api/admin/classes/:id`, etc., or NoSQL operator injection (`$ne`, `$where`, `__proto__`). | Global recursive key sanitizer (`$`, `.`, `__proto__`, `constructor`), Zod schemas, and explicit `pickAllowedFields` allowlists on updates. |
| **Tampering / Business Logic** | Student manipulating `PATCH /api/students/targets/:id` to self-award XP on metric/mentor targets, or submitting before contest start. | Blocked manual updates on non-`custom` / mentor targets (`403`); enforced `isPublished` & contest time windows (`startTime`); enforced magic-byte validation on file uploads. |
| **Repudiation** | Silent privilege escalation, student password resets, mark edits, or failed admin access without audit trail. | Structured `SecurityAuditLog` persisted in MongoDB (180-day TTL) + sanitized alerts (`auditService.js`) with credential redaction and admin log viewer (`GET /api/admin/audit-logs`). |
| **Information Disclosure** | Arbitrary `*.vercel.app` origins reading authenticated student PII via CORS; stolen JWT from `localStorage`; leaked `expectedPoints`/upcoming contest answers. | Strict explicit `CLIENT_URL` CORS allowlist (removed wildcard `*.vercel.app`); removed `localStorage` token storage; short-lived access JWT (`15m`) + rotating `HttpOnly` refresh cookie; scrubbed answer keys/rubrics and CSV formula prefixes. |
| **Denial of Service** | ReDoS via unescaped `$regex` student search, oversized JSON bodies, or connection exhaustion. | Regex metacharacters escaped (`escapeRegExp`), search length capped (80 chars), JSON limit capped at `2mb`, Node HTTP server `requestTimeout`/`headersTimeout`, and strict rate limits. |
| **Elevation of Privilege** | Student passing `?subjectId=<other_class>` to `/api/students/quizzes` or `/contests`; `teacher` accessing all classes; unauthenticated Socket.IO room joins. | Enforced `verifySubjectAccess` across all student quiz/contest queries; scoped `teacher` access in `rbac.js`; required valid session verification in Socket.IO handshake. |
