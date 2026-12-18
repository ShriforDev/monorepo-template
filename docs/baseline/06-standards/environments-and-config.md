# Environments and Configuration

> **Status:** Adopted

## Environments

| Environment | Purpose | Deployed by |
|---|---|---|
| **local** | Developer machine, Docker Compose, fake data | You |
| **staging** | A copy of prod on AWS, with test data | Every merge to `main` |
| **prod** | Real users | A release tag (`v1.2.0`) |

Each environment has its **own database, secrets and domain** (e.g. `staging.myapp.com`). Staging never touches prod data.

**Preview environments** (one temporary copy per PR) are not used. They add cost and setup, and pay off only with a larger team.

## Configuration principle

**Config lives in environment variables, never in code.** The same code runs in every environment; only the variables change (the Twelve-Factor App rule).

- `.env.example` is committed and lists every variable with fake values.
- `.env` holds real local values and is gitignored.

## How each part gets its config

| Part | When config is read | Source |
|---|---|---|
| Backend | **At runtime** | Local: `.env`. AWS: SSM Parameter Store, loaded at deploy. The **same Docker image** moves from staging to prod. |
| Web | **At build time** (`VITE_*`) | CI builds once per environment, e.g. `VITE_API_URL=https://api.staging.myapp.com` |
| Mobile | **At build time** (`EXPO_PUBLIC_*`) | One EAS profile per environment in `eas.json`: `development`, `preview` (staging), `production` |

## Rules

- **No secrets in web or mobile, ever.** Anything baked into a frontend is public; anyone can read the bundle. Only public values (like the API URL) go there.
- **The backend validates every env var at startup** and refuses to start if one is missing or invalid. A clear crash beats a silent bug.
- Names use `UPPER_SNAKE_CASE`, grouped by prefix: `DB_*`, `REDIS_*`, `SMTP_*`.
- **Staging and prod are isolated:** separate AWS accounts ideally, or at minimum separate VPCs and IAM roles.
