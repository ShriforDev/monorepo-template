# Database and Migrations

> **Status:** Adopted

## Decision

- **PostgreSQL**, with extensions as needed (e.g. TimescaleDB, PostGIS).
- **ORM** for queries in backend code.
- **Plain SQL migration files**, one folder per service (`db/<service>/migrations`), applied by **Atlas**.

Table design, naming, standard columns and deletion rules: see [Schema conventions](schema-conventions.md).

## ORM and migrations stay separate

| Concern | Tool | Language-specific? |
|---|---|---|
| How code talks to the database | ORM (e.g. Ent for Go, SQLAlchemy for Python) | Yes, and that is fine |
| The database's history | SQL migration files | No: any tool or language can read them |

If the backend moves to another language, `db/` stays untouched and only the ORM changes.
Atlas can read schemas from many ORMs, not only Ent.

**Avoid** ORMs whose migrations exist only as code (e.g. Alembic's Python scripts). They tie the database history to one language.

## Workflow

1. Change the ORM schema in `backend/services/<service>/`.
2. Run `bun run db:diff <name>`. Atlas compares the schema with the database and writes a SQL migration into that service's `db/<service>/migrations`.
   (`bun run` here only launches the backend's own tool; Bun plays no other part in the backend.)
3. **Read the generated SQL before merging.** The tool cannot tell a renamed column from a drop plus an add, and the second loses data.
4. Apply with `bun run db:migrate`, which runs each service's folder in the fixed dependency order.

## Generated vs hand-written

| Generated | Hand-written (or edited) |
|---|---|
| Tables, columns, indexes, foreign keys | RLS policies, triggers, functions |
| | Extensions (`CREATE EXTENSION IF NOT EXISTS …`) |
| | Data fixes ("set old rows to X") |

## Migration rules

- **Forward-only.** Never edit a merged migration; add a new one.
- **Expand, then contract.** Add the new column → deploy code that uses it → remove the old column later. Old app versions are still running.
- **Deploy order:** run migrations first, then start the new backend.
- **Extensions** are enabled in migrations, and the local Docker image must include them (e.g. `timescaledb-ha` bundles TimescaleDB and PostGIS).

## Hosting

- **AWS RDS supports only a fixed list of extensions. TimescaleDB is not on it.** Check the list before choosing RDS.
- If TimescaleDB is needed: self-host Postgres in Docker on EC2, or use Timescale Cloud.

## Self-hosted Postgres: required

- **Backups:** nightly `pg_dump` to S3 at minimum; **pgBackRest** or **WAL-G** preferred (point-in-time restore).
- **Restore drills:** test a restore regularly. An untested backup is not a backup.
- **Isolation:** separate instance or volume from the backend, private network only, no public port.
