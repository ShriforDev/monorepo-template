# Changelog

All notable changes to the baseline. Versions follow [Semantic Versioning](https://semver.org): a **major** version changes or removes a rule, a **minor** version adds one, a **patch** fixes wording.

## 0.1.0 — 2026-12-18

First release.

- Repository layout: `apps/`, `packages/`, `backend/services/`, `backend/libs/`, `contracts/`, `gen/`, `db/`, `infra/`, `docs/baseline/` + `docs/project/`.
- API: OpenAPI contract, conventions (no success envelope, RFC 9457 errors, cursor pagination, idempotency keys), gRPC between services, events with outbox, inbox and dead letters.
- Database: PostgreSQL, Atlas migrations per service, schema conventions, internal and public identifiers, shared system tables.
- Infrastructure: S3 + CloudFront, Docker on EC2, EAS, Terraform, GitHub Actions, OIDC, SSM; gateway for two or more services.
- Standards: authentication, environments and configuration, testing, observability.
