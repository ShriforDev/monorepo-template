# Baseline

The engineering standards every project built from this template follows.
Each document records a decision, the reason for it, and the rules that follow from it.

> **Version:** see [`VERSION`](VERSION) · Changes: [`CHANGELOG.md`](CHANGELOG.md)

**Inside a project this folder is read-only.** Project-specific choices go in [`docs/project/`](../project/decisions.md); a knowing departure from a rule goes in [`docs/project/deviations.md`](../project/deviations.md). Improvements to a standard are made in the template repository and synced into projects.

## Contents

### 1. Architecture
- [Repository layout](01-architecture/repo-layout.md): one layout for every project, services, contracts, what goes where, root commands
- [Tech stack](01-architecture/tech-stack.md): TypeScript, React, Vite, Expo and Bun, and how they fit

### 2. API
- [API contract](02-api/api-contract.md): OpenAPI as the single source of truth, code generation, compatibility
- [API conventions](02-api/api-conventions.md): response shape, errors, headers, idempotency, pagination
- [Service-to-service communication](02-api/service-to-service.md): gRPC contracts, read/write rules, errors, reliability, security
- [Events and messaging](02-api/events.md): Kafka or NATS JetStream, outbox, inbox, retries, dead letters

### 3. Backend
- [Backend](03-backend/backend.md): any language, what every backend must provide, which language when

### 4. Database
- [Database and migrations](04-database/database-and-migrations.md): PostgreSQL, ORM vs migrations, extensions, backups
- [Schema conventions](04-database/schema-conventions.md): one fact one place, naming, standard columns, soft delete, versioning

### 5. Infrastructure
- [Infrastructure and hosting](05-infrastructure/infrastructure.md): CDN, Docker, Terraform, folder layout
- [CI/CD pipelines](05-infrastructure/ci-cd-pipelines.md): workflows, deploy flows, release rules
- [Secrets and cloud access](05-infrastructure/secrets-and-access.md): OIDC, SSM Parameter Store, Secrets Manager

### 6. Standards
- [Authentication](06-standards/auth.md): session tokens, storage, authorization
- [Environments and configuration](06-standards/environments-and-config.md): local, staging, prod; env vars
- [Testing](06-standards/testing.md): unit tests in CI, database tests locally
- [Observability](06-standards/observability.md): logs, trace IDs, optional Grafana stack

### 7. Roadmap
- [Open topics](07-roadmap/open-topics.md): standards still to be defined

### 8. Reference
- [Glossary](08-reference/glossary.md): every term used in these documents, in one line each

## Decision summary

| Area | Decision |
|---|---|
| Web | TypeScript + React + Vite |
| Mobile | TypeScript + React Native + Expo (one app for iOS and Android) |
| Package manager | Bun workspaces |
| API | OpenAPI contract, generated TS client and server stubs |
| Service-to-service | gRPC; contracts once in `contracts/proto/` (named by domain), generated with Buf; single DB: join to read, gRPC to write; separate DBs: gRPC for both |
| Events | Kafka or NATS JetStream (chosen per project); outbox + inbox required; 5 retries then `dead_letter_events` table; Protobuf contracts |
| API responses | No envelope on success; RFC 9457 errors; cursor pagination and idempotency keys required |
| Repository layout | One layout for every project: `backend/services/<service>/` always, shared code in `backend/libs/`, single sources in `contracts/`, generated code in `gen/` |
| Backend | Any language; Go by default |
| Database | PostgreSQL; ORM for queries; SQL migrations via Atlas, one folder per service |
| Schema design | One fact, one place; snake_case, plural tables; schema per service; never hard delete; optimistic locking |
| Identifiers | Internal `id` (UUID v7, never exposed) + prefixed `public_id` (the only ID clients see); prefixes in `contracts/prefixes.yaml` |
| Web hosting | S3 + CloudFront |
| Backend hosting | Docker image → ECR → EC2 |
| Gateway | Present with 2+ services; own code or ready-made (Traefik, Envoy, Kong), developer's choice; no ALB by default |
| Mobile delivery | EAS Build, Submit and Update |
| Infra as code | Terraform |
| Cloud access from CI | GitHub OIDC (no stored keys) |
| Secrets | SSM Parameter Store |
| Auth | Session tokens (`httpOnly` cookie on web, SecureStore on mobile) |
| Environments | local, staging, prod |
| Testing | Unit tests in CI; database tests locally |
| Observability | Always: JSON logs to stdout (rotated), trace ID, `/health`. Optional: OpenTelemetry + Grafana stack |
