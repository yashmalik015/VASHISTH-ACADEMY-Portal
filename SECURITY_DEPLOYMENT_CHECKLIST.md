# Production Security Deployment Checklist

Complete every item before serving real student and academic data in production.

## 1. Secrets & Credential Hygiene
- [ ] **Rotate `JWT_SECRET`** on Vercel Backend to a freshly generated 64-character hex string (`>= 32` chars is enforced at startup in production).
- [ ] **Rotate Primary Admin Password** via the portal **Change Password** flow (or Force Password Change modal) so the account uses an **Argon2id** hash and invalidates prior tokens (`ADMIN_INITIAL_PASSWORD` default `'1234567890'` must never be active in production).
- [ ] **Enable Admin TOTP MFA** for `yashmalik015@gmail.com` and any delegated administrators from **Admin Console -> Admin Access**.
- [ ] **Rotate MongoDB Atlas DB Credentials** if ever typed in shared/debug contexts, and verify the Atlas Database User has `readWrite` privilege on the portal database only (not `atlasAdmin`).
- [ ] Confirm `.env`, `server/.env`, `client/.env`, and `.db-data/` remain ignored by `.gitignore` and have zero tracked commits (`git ls-files .env client/.env server/.env` returns empty).

## 2. Vercel Hosting & Network Configuration
- [ ] **Backend (`server-gold-alpha-68.vercel.app`)**:
  - Set `NODE_ENV=production`
  - Set `CLIENT_URL=https://vashisth-academy-portal-client.vercel.app` (exact origin; avoid wildcard `*.vercel.app` via `ALLOWED_ORIGIN_PATTERNS` unless strictly scoped regex for your own project slug).
  - Configure `CLOUDINARY_*` credentials so student/lecture file uploads never fall back to ephemeral `/tmp/va-uploads`.
  - Configure `SMTP_*` credentials so password reset & email verification messages deliver over TLS instead of development fallback.
- [ ] **Frontend (`vashisth-academy-portal-client.vercel.app`)**:
  - Set `VITE_API_URL=/api` (or unset so `client/vercel.json` proxy handles `/api/*` first-party same-origin).
  - Verify security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`) via `curl -I https://vashisth-academy-portal-client.vercel.app`.
  - Verify `vercel.json` is not serving any sourcemaps or secrets in `dist/assets/`.

## 3. MongoDB Atlas Hardening
- [ ] Ensure `mongodb+srv://` TLS connection string is in use (`tls=true`).
- [ ] Replace `0.0.0.0/0` Network Access with **Vercel Static Outbound IPs / PrivateLink** when running on a plan that supports static egress.
- [ ] Enable MongoDB Atlas automated snapshots & point-in-time recovery.
- [ ] Verify TTL indexes are built cleanly on `Session.expiresAt` (automatic expired-session cleanup) and `SecurityAuditLog.createdAt` (180-day retention).

## 4. Verification Before Go-Live
- [ ] Execute `npm run test:security --prefix server` cleanly in CI before every merge to `main`.
- [ ] Execute `npm run build --prefix client` with zero errors.
- [ ] Run `npm audit --prefix server --omit=dev` and `npm audit --prefix client` to inspect for new advisories.
- [ ] Confirm `/api/health` returns `200` with `dbReady: true` without exposing environment details.
