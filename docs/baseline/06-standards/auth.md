# Authentication

> **Status:** Adopted

## Decision

Authentication is built into the backend using **session tokens**.

| Client | Token storage | How it is sent |
|---|---|---|
| Web | `httpOnly`, `Secure`, `SameSite=Lax` cookie | Automatically, by the browser |
| Mobile | SecureStore (iOS Keychain / Android Keystore) | `Authorization: Bearer <token>` |

Because the backend may be any language, auth relies only on open standards (cookies, Bearer tokens, OAuth/OIDC), never on a library tied to one language.

## How it works

1. The user signs in (OTP, password or a social provider) through the backend.
2. The backend creates a **random session token** and stores only its **hash** in Postgres.
3. Every request carries the token; the backend looks it up.
4. Logout or a ban deletes the row, and the token stops working immediately.

## Session token vs JWT

A cookie is only *where* a token travels. It can carry either kind.

| | **JWT**: a signed ID card | **Session token**: a cloakroom ticket |
|---|---|---|
| Contains | User data (id, role, expiry), signed by the server | A random string; the data stays in the database |
| Checked by | Verifying the signature, with no database lookup | Looking the token up in the database |
| Revocation | Hard: stays valid until it expires | Instant: delete the row |
| Best for | Many services verifying identity independently | One backend (monolith) |

Both work on web and mobile. The security risk in a typical JWT setup is the **storage** (e.g. `localStorage`, readable by any XSS bug), not the token type.

**Revisit when:** the system splits into many services. Then use a short-lived access JWT (~15 min) plus a database-backed refresh token rotated on every use, stored the same way as above.

## Options considered

| Option | Outcome |
|---|---|
| **A. Own auth with session tokens** | **Adopted.** Simple, any language, free, full control, instant revocation. |
| B. Hosted provider (Auth0, Clerk, Cognito, Firebase) | Rejected as default: per-user cost, vendor lock-in, harder revocation. |
| C. Self-hosted identity server (Keycloak, Zitadel) | Use only when a client requires enterprise SSO (SAML, Azure AD). |

## Rules

- Passwords, if used, are hashed with **argon2id**.
- OTPs are short-lived, single-use and rate-limited.
- Login endpoints are rate-limited.
- Tokens are never stored in `localStorage`, written to logs, or placed in URLs.
- **Authorization lives in the backend:** roles map to permissions, checked on every request. The frontend is never trusted.
- Multi-tenant apps scope every query to the tenant, with Postgres **RLS** as a safety net.
