# CI/CD Pipelines

> **Status:** Adopted · Platform: GitHub Actions

## Workflows

```
.github/workflows/
├── ci.yml              # every PR: format, lint, typecheck, unit tests, codegen drift check, prefix registry check, buf lint + breaking
├── deploy-web.yml      # apps/web/** changed  → build → S3 sync → CloudFront invalidation
├── deploy-backend.yml  # per service: backend/services/<service>/** or db/<service>/** changed
│                       #   → Docker image → ECR → migrate → deploy to EC2
├── deploy-mobile.yml   # apps/mobile/** changed → EAS Update (JS fix) or EAS Build (release)
└── terraform.yml       # infra/terraform/** changed → plan on PR, apply on merge
```

## Release flow

| Event | Result |
|---|---|
| Pull request | Checks only (`ci.yml`) |
| Merge to `main` | Deploy to **staging** |
| Release tag (`v1.2.0`) | Deploy to **prod** |

**Path filters:** each deploy workflow runs only when its own folder changes.

| Changed | Deploys |
|---|---|
| `apps/web/**` | Web |
| `apps/mobile/**` | Mobile |
| `backend/services/<service>/**` or `db/<service>/**` | That service only |
| `backend/libs/<language>/**` | Every service in that language |
| `contracts/**` or `gen/**` | Every service that uses the changed contract, plus web and mobile for `openapi.yaml` |
| `db/shared/**` | Every service (each gets its own generated migration) |

## Web deploy

1. Check out the code.
2. `bun install && bun run build` produces `apps/web/dist/`.
3. `aws s3 sync dist/ s3://<bucket> --delete` uploads it.
4. `aws cloudfront create-invalidation --paths "/*"` clears cached copies.

Users see the new version within about a minute. **Rollback:** re-run the deploy for the previous commit.

## Backend deploy

Runs **per service**: each service in `backend/services/` has its own image and deploys independently.

1. Build the service's Docker image and tag it with the commit.
2. Push it to ECR.
3. Run that service's database migrations (`db/<service>/migrations`).
4. EC2 pulls the new image and restarts the container.

The **same image** is promoted from staging to prod. **Rollback:** run the previous image.

## Mobile deploy

- JavaScript-only change: **EAS Update**.
- Native change or store release: **EAS Build**, then **EAS Submit**.

## Rules

- No AWS access keys stored in GitHub; use OIDC. See [Secrets and cloud access](secrets-and-access.md).
- CI is the only path to staging and prod. No manual builds on servers.

## Build order for a new project

1. `ci.yml`
2. `deploy-web.yml`
3. `backend/services/<service>/Dockerfile` + `deploy-backend.yml`
4. Terraform
5. `eas.json` + `deploy-mobile.yml`

Each step works on its own, so you can stop after any of them.
