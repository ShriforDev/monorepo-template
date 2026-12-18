# Project Decisions

Choices the baseline leaves to each project. Fill this in **before writing code**; most of these are made once and not changed later.

| Field | Value |
|---|---|
| Project | |
| Baseline version | see [`docs/baseline/VERSION`](../baseline/VERSION) |
| Owner | |
| Started | |

## Decisions

| Decision | Options | Choice | Reason |
|---|---|---|---|
| Backend language(s) | Go (default), TypeScript, Python, Java/Kotlin — see [Backend](../baseline/03-backend/backend.md) | | |
| Services | One service (modular monolith) to start, or several — see [Repository layout](../baseline/01-architecture/repo-layout.md#services) | | |
| Database topology | Single database, or separate databases — see [Schema conventions](../baseline/04-database/schema-conventions.md#database-topology-and-foreign-keys) | | |
| Postgres hosting | Self-hosted on EC2, or RDS — see [Database](../baseline/04-database/database-and-migrations.md#hosting) | | |
| Postgres extensions | e.g. none, PostGIS, TimescaleDB | | |
| Multi-tenant | Yes (`tenant_id` + RLS) or no | | |
| Event broker | None yet, Kafka, or NATS JetStream — see [Events](../baseline/02-api/events.md#broker) | | |
| Gateway (2+ services) | Not needed, own code, Traefik, Caddy, Envoy, Kong — see [Infrastructure](../baseline/05-infrastructure/infrastructure.md#gateway-one-front-door-for-several-services) | | |
| Clients | Web, mobile, or both | | |
| Full observability stack | `OBSERVABILITY_ENABLED` true or false — see [Observability](../baseline/06-standards/observability.md) | | |

## Services

One row per backend service. The name is used everywhere: folder, migrations, schema, database user, image.

| Service | Language | Owns (domains) | Depends on |
|---|---|---|---|
| | | | |

## Later decisions

Record any later project-level decision here: date, decision, reason.

| Date | Decision | Reason |
|---|---|---|
| | | |
