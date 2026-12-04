# Security Configuration Guide

> Never commit `.env` files, API secrets, database URIs, or private keys to Git. Store secrets strictly in your hosting provider's encrypted environment variable manager (e.g., Vercel Environment Variables).

## 1. Backend Environment Variable Names (`server/.env` / Vercel Backend Project)

| Variable Name | Required | Purpose & Security Guidance |
|---|---|---|
| `NODE_ENV` | Yes (Prod: `production`) | Enables `Secure` cookies, HSTS, fail-fast secret enforcement, and sanitized error messages. |
| `PORT` | Local only | Express HTTP listen port for local execution (e.g. `5001`). Not required on Vercel serverless. |
| `CLIENT_URL` | Yes | Comma-separated exact allowed frontend origin(s), e.g. `https://vashisth-academy-portal-client.vercel.app`. Never set `*`. |
| `ALLOWED_ORIGIN_PATTERNS` | Optional | Comma-separated strict regex patterns for authorized deployment previews (e.g. `^https://vashisth-academy-portal-client-[a-z0-9-]+\\.vercel\\.app$`). |
| `MONGODB_URI` | Yes | MongoDB Atlas SRV connection string (`mongodb+srv://...`) using a **least-privilege** `readWrite` DB user (NOT Atlas org/project admin or `atlasAdmin`) and TLS enforced. |
| `JWT_SECRET` | Yes (Prod fatal if missing/weak) | Cryptographically random secret **>= 32 characters** (recommended 64+ hex/base64 chars) used to sign HS256 short-lived access tokens (`15m`). Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `ACCESS_TOKEN_EXPIRES_IN` | Optional (default `15m`) | Access token lifetime (`15m` recommended). Kept short because rotating `va_refresh` cookie handles seamless renewal. |
| `REFRESH_TOKEN_EXPIRES_DAYS` | Optional (default `7`) | Rotating DB-backed session (`va_refresh`) lifetime in days. |
| `MFA_ENCRYPTION_KEY` | Recommended | Dedicated 32+ char secret for AES-256-GCM encryption of admin TOTP MFA secrets at rest (defaults to `JWT_SECRET` if omitted; separate key enables independent rotation). |
| `ADMIN_EMAIL` | Yes | Primary Super Administrator email (non-removable primary owner on `/admin/access`). |
| `ADMIN_INITIAL_PASSWORD` | Bootstrap only | Strong password (`10+` mixed chars) used **only** if primary admin does not yet exist in DB. Remove or clear after bootstrap; force-rotate immediately upon first login. |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth Web Client ID used by backend `OAuth2Client.verifyIdToken` to validate audience (`aud`). Must match `VITE_GOOGLE_CLIENT_ID`. |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth client secret (backend only, never expose to React). |
| `CLOUDINARY_CLOUD_NAME` | Recommended (Prod) | Cloudinary cloud identifier for persistent cloud media/document storage (Vercel `/tmp` is ephemeral and should not hold long-term submissions). |
| `CLOUDINARY_API_KEY` | Recommended (Prod) | Cloudinary API key (backend only). |
| `CLOUDINARY_API_SECRET` | Recommended (Prod) | Cloudinary API secret (backend only). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Recommended | Authenticated TLS SMTP transport for password reset & verification emails. |

---

## 2. Frontend Environment Variable Names (`client/.env` / Vercel Frontend Project)

> **Zero Secrets Rule:** Any variable prefixed with `VITE_` is embedded publicly into the compiled JavaScript bundle served to every visitor. NEVER put database URIs, JWT secrets, SMTP credentials, Cloudinary secrets, or Google client secrets in `client/.env`.

| Variable Name | Required | Purpose & Guidance |
|---|---|---|
| `VITE_API_URL` | Recommended: `/api` | Using `/api` leverages `client/vercel.json` same-origin rewrites so `HttpOnly` auth cookies (`va_token`, `va_refresh`) and CSRF cookies work reliably as first-party cookies in Safari, Firefox, and Chrome without cross-site cookie blocking. |
| `VITE_SOCKET_URL` | Local dev only | WebSocket server URL for local development (`http://localhost:5001`). Leave unset in Vercel serverless production (Vercel functions do not support persistent WebSockets). |
| `VITE_GOOGLE_CLIENT_ID` | Optional | Public OAuth Client ID (same public client identifier as `GOOGLE_CLIENT_ID`). |

---

## 3. MongoDB Atlas Network & Least-Privilege Recommendations

- **Do NOT rely permanently on `0.0.0.0/0` unless mitigated**:
  - Standard Vercel Serverless deployments use dynamic outbound IPs unless upgraded to **Vercel Static IPs / Secure Compute (Enterprise)**.
  - Where static egress IPs or VPC peering / **AWS PrivateLink** are available on your Vercel + MongoDB Atlas tier, restrict Atlas **IP Access List** strictly to those NAT/peering CIDR ranges instead of `0.0.0.0/0`.
  - Until static egress IPs / PrivateLink are provisioned: minimize blast radius with a **24+ character random database password**, **database user scoped solely to `readWrite` on the single portal database** (no `clusterMonitor`, no `userAdminAnyDatabase`), mandatory **TLS (`tls=true` in SRV URI)**, and automated continuous Atlas backups / snapshots.
- **Secret Rotation Guidance**:
  - Rotate `JWT_SECRET` (invalidates all active sessions), `MFA_ENCRYPTION_KEY`, MongoDB Atlas user passwords, and any default bootstrap password (`ADMIN_INITIAL_PASSWORD`) immediately if suspected exposed or on a 90-day cadence.
  - Because `server/.env` previously contained placeholder or setup credentials during deployment debugging, rotate the primary administrator password (via UI Change Password -> Argon2id hash + session invalidation), ensure Vercel `JWT_SECRET` is uniquely generated (64+ hex chars), and rotate MongoDB Atlas user credentials cleanly.
