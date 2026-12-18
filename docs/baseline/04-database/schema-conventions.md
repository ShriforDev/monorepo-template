# Database Schema Conventions

> **Status:** Adopted

How every table, column, schema and relation is designed. For tooling and migration workflow, see [Database and migrations](database-and-migrations.md).

## Core principle: one fact, one place

**Every fact is stored exactly once, in one column, in one table.** Everything else refers to it by foreign key.

- ❌ `orders.customer_name`: drifts the moment the user renames themselves.
- ✅ `orders.user_id → identity.users(id)`: the name is read through a join.

**Nothing that can be derived is stored or asked for again.** If `born_on` is stored, age is always calculated, never saved and never asked of the user. The same applies to totals, counts, statuses that follow from other columns, and any other derivable value.

### Allowed: snapshots

A snapshot records **what was true at a moment** (what was charged, where it was shipped). It is a different fact from the current value, and it must not change when the current value changes.

- An invoice keeps the price and address **as they were at purchase**.
- Snapshot columns are named so the meaning is explicit: `charged_amount`, `billed_address`.

### Allowed: values Postgres derives itself

Generated columns and materialized views are allowed, because Postgres keeps them correct. Values kept in sync by application code are never allowed.

## Naming

| Thing | Rule | Example |
|---|---|---|
| Everything | `snake_case`, lowercase, English, no abbreviations | `phone_number`, not `ph_no` |
| Schema | Service or module name, singular | `identity`, `billing` |
| Table | **Plural** noun | `users`, `order_items` |
| Primary key (internal) | Always `id` | `users.id` |
| Public identifier | Always `public_id` | `users.public_id` |
| Foreign key | `<singular table>_id`, always referencing the internal `id` | `orders.user_id` |
| Reference across separate databases | `<singular table>_public_id` (no FK possible) | `orders.user_public_id` |
| Boolean | `is_` / `has_` prefix | `is_active`, `has_verified_email` |
| Timestamp | `_at` suffix, `timestamptz`, UTC | `created_at` |
| Date only | `_on` suffix, `date` | `born_on` |
| Money | `_amount` (integer, smallest unit) + `currency` | `total_amount`, `currency` |
| Snapshot | Name states it is historical | `charged_amount`, `billed_address` |
| Primary key constraint | `pk_<table>` | `pk_users` |
| Foreign key constraint | `fk_<table>_<column>` | `fk_orders_user_id` |
| Unique constraint | `uq_<table>_<columns>` | `uq_users_email` |
| Index | `idx_<table>_<columns>` | `idx_orders_created_at` |
| Check constraint | `chk_<table>_<rule>` | `chk_orders_status` |

The API uses `camelCase`. The ORM or code generator maps `created_at` ↔ `createdAt`; names are never translated by hand.

## Types

| Data | Type |
|---|---|
| Internal ID (`id`) | `uuid`, **v7** (unique everywhere, time-sortable) |
| Public ID (`public_id`) | `text`, prefixed and random (see [Identifiers](#identifiers)) |
| Timestamps | `timestamptz` |
| Money | `bigint` in the smallest unit, plus `currency` (`text`, ISO 4217) |
| Enums | `text` + `CHECK` constraint (adding a value is one migration; native `ENUM` is hard to change) |
| Free text | `text` (no arbitrary `varchar(n)` limits; validate length in the app) |
| Flexible structured data | `jsonb`, only for data that is genuinely schemaless; never for fields that could be columns |

## Schemas

- **One Postgres schema per service or module.** Nothing is created in `public`.
- **Only the owning service writes to its schema.** Other services may read through allowed references, never insert or update.
- One deployable (modular monolith): one schema per module, e.g. `identity`, `billing`, `orders`.
- Several services: one schema per service.

## Database topology and foreign keys

The topology is **chosen once, at project start, and never changed mid-way.**

| Topology | Cross-schema foreign keys |
|---|---|
| **Single database** (all schemas in one Postgres database) | **Allowed**, e.g. `billing.invoices.user_id → identity.users(id)` |
| **Separate databases** (one per service) | **Not allowed.** Store the other service's `public_id` only (`user_public_id`); read the data from the owning service over gRPC. Still never copy its fields. |

Inside one schema, foreign keys are **always** used for every relation.

### Reaching another service's data

| Topology | Read | Write |
|---|---|---|
| **Single database** | Cross-schema **join** | **gRPC** call to the owning service |
| **Separate databases** | **gRPC** call to the owning service | **gRPC** call to the owning service |

A service writes **only its own schema** directly. Each service has its own database user: read + write on its own schema, read-only on others (single database) or no access (separate databases). See [Service-to-service communication](../02-api/service-to-service.md).

## Identifiers

Every business table has **two identifiers with different jobs**.

| Column | Type | Used for | Visibility |
|---|---|---|---|
| `id` | `uuid` (v7) | Primary key, foreign keys, joins, backend logic | **Internal only. Never leaves the backend.** |
| `public_id` | `text` | APIs, URLs, frontend, support tickets, cross-service references | The **only** identifier clients ever see |

```
users
├── id         01938a4e-7c1b-7d2e-9f3a-5b6c7d8e9f01   ← internal
└── public_id  usr_7Kp2mXq9LwR4nT8vB3cZ               ← exposed
```

**Why two:** the internal key stays free to serve the database (joins, FKs, time ordering), while the public key serves the outside world (unguessable, leaks no creation time, readable type). Clients never depend on internal keys.

`public_id` is random, not derived from `id`, so it is not a duplicate fact.

### Public ID format

```
usr_7Kp2mXq9LwR4nT8vB3cZ
└┬┘ └─────────┬────────┘
prefix   random part
```

| Part | Rule |
|---|---|
| Prefix | 2–4 lowercase letters, unique per table, from the prefix registry |
| Separator | `_` |
| Random part | Fixed length, URL-safe letters and digits, from a cryptographically secure generator |

### Prefix registry

One file, `contracts/prefixes.yaml`, maps **every prefix to its table across all schemas and services**. It is the single source of truth for prefixes.

```yaml
# contracts/prefixes.yaml
usr: identity.users
ses: identity.sessions
ord: orders.orders
itm: orders.order_items
inv: billing.invoices
```

Postgres cannot check that a prefix is unique across tables or schemas, so the repository enforces it:

| Check (CI) | Fails when |
|---|---|
| Unique prefixes | A prefix appears twice |
| Full coverage | A business table in the migrations has no prefix |
| Format | A prefix breaks the format rules |

**Prefixes are never reused**, even after their table is dropped. A retired prefix stays in the file, marked as retired.

### Generation

- Code generation reads `contracts/prefixes.yaml` and produces a constant per table. No one hand-types `"usr_"` in code.
- The repository layer's **create hook** generates `public_id` from that constant on every insert.
- Each table also carries `CHECK (public_id LIKE 'usr\_%')`, so even a manual SQL insert cannot use the wrong prefix.

### Rules

- `public_id` is `NOT NULL`, `UNIQUE`, set once on insert and **never changed**.
- In API JSON the field is named **`id`**, and its value is the `public_id`. Clients never learn that an internal ID exists.
- The backend resolves `public_id → id` **once, at the API edge** (`repo.Users.GetByPublicID(ctx, "usr_7Kp…")`), and uses the internal `id` from there on.
- The internal `id` never appears in responses, URLs, pagination cursors, error messages or user-facing logs.
- Link tables and system tables have no `public_id`; they are never addressed directly by clients.

## Standard columns

### Every table

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` (v7) | Internal primary key. Never reused, never exposed. |
| `public_id` | `text` | Prefixed public identifier. `NOT NULL UNIQUE`, never changed. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()`. Never updated. |
| `created_by` | `uuid` → `users.id` | Who created it. `NULL` = system or job. |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()`. Set by a trigger on every update. |
| `updated_by` | `uuid` → `users.id` | Who last changed it. `NULL` = system or job. |
| `deleted_at` | `timestamptz` | `NULL` = live. Set = soft-deleted, and when. |
| `deleted_by` | `uuid` → `users.id` | Who deleted it. |
| `version` | `int` | `NOT NULL DEFAULT 1`. Incremented on every update (optimistic locking). |

### Only when it applies

| Column | When |
|---|---|
| `tenant_id` | Multi-tenant apps: every tenant-owned table, protected by RLS |
| `is_active` | Tables with a real on/off state (a disabled user, a paused product) |

### Link tables

Pure many-to-many tables (e.g. `user_roles`) carry the two foreign keys plus `created_at`, `created_by`, `deleted_at` and `deleted_by`. They are never edited, only added or removed.

### System tables

Technical tables such as idempotency keys hold short-lived technical state, not business data. They are exempt from standard columns, `public_id` and soft delete, and are purged on a schedule.

## Shared system tables

Some system tables are needed by **every service**, in **its own schema**. Each is defined **once** and generated into every service; it is never copied by hand.

### How a shared table is defined

```
db/shared/idempotency_keys.sql          ← written once: the desired state
        │  included by every service's schema
        ▼
identity        billing        orders
        │  bun run db:diff (Atlas compares desired state with each database)
        ▼
db/identity/migrations/…_idempotency_keys.sql   ← generated
db/billing/migrations/…_idempotency_keys.sql    ← generated
db/orders/migrations/…_idempotency_keys.sql     ← generated
```

- The definition lives in `db/shared/<table>.sql`, independent of any backend language.
- Each service's schema includes it; `db:diff` generates the migration into each service's own folder.
- A change is made once in the shared file. Running `db:diff` gives every service its own new migration.
- **CI check:** fails if any service's table differs from the shared definition.

**Rejected alternatives**

| Alternative | Why not |
|---|---|
| Copy the same `CREATE TABLE` into every service's migrations | The definition exists N times and drifts as soon as one copy is missed |
| One table shared by all services | Services would write outside their own schema, and it is impossible with separate databases |

**Shared system tables**

| Table | Purpose | Specified in |
|---|---|---|
| `idempotency_keys` | Request deduplication | [Below](#idempotency_keys) |
| `outbox_events` | Events waiting to be published | [Events → Outbox](../02-api/events.md#outbox-sender) |
| `inbox_events` | Events already handled, per consumer | [Events → Inbox](../02-api/events.md#inbox-receiver) |
| `dead_letter_events` | Events that failed after all retries | [Events → Dead letters](../02-api/events.md#dead_letter_events) |

`db/shared/` also holds one shared function, `set_updated_at()`, the trigger that keeps `updated_at` correct on every business table.

A service may change a shared definition (one PR, applied to every service) but never defines its own version of these tables.

### `idempotency_keys`

Remembers that a request was already handled, so a retry returns the saved result instead of running again. Behaviour is specified in [API conventions → Idempotency](../02-api/api-conventions.md#idempotency).

| Column | Type | Null | Purpose |
|---|---|---|---|
| `scope` | `text` | No | Who sent the request: the user's internal ID, the calling service's name (gRPC), or `anonymous` |
| `key` | `uuid` | No | The client's `Idempotency-Key` |
| `request_hash` | `text` | No | Hash of method + path + body; detects a key reused for a different request |
| `status` | `text` | No | `processing` or `done` |
| `response_code` | `int` | Yes | HTTP or gRPC status to replay; set when `done` |
| `response_body` | `jsonb` | Yes | Body to replay; `NULL` for `204` or while `processing` |
| `created_at` | `timestamptz` | No | `DEFAULT now()`. Start of the current attempt |

| Constraint / index | Definition |
|---|---|
| `pk_idempotency_keys` | Primary key `(scope, key)` |
| `chk_idempotency_keys_status` | `status IN ('processing', 'done')` |
| `idx_idempotency_keys_created_at` | Index on `(created_at)`, for cleanup |

**Rules**

- Only **success and 4xx** results are saved. On a 5xx, the row is removed so a retry runs again.
- A row still `processing` **60 seconds** after `created_at` is abandoned (the server crashed mid-request). The next retry takes it over and resets `created_at`.
- Rows older than **24 hours** are deleted by a cleanup job. How the job runs is decided with scheduled jobs ([Open topics](../07-roadmap/open-topics.md)).

**Why no other columns**

| Not included | Reason |
|---|---|
| `id`, `public_id` | The primary key is `(scope, key)`; clients never address these rows |
| `created_by`, `updated_by` | `scope` already records who; another column would store the same fact twice |
| `updated_at` | The row changes once (`processing` → `done`) and nothing reads that time |
| `deleted_at`, `deleted_by` | Rows are purged after 24 hours, not soft-deleted |
| `version` | Only the owning request updates the row; the primary key already blocks others |
| `tenant_id` | Read only by backend middleware by `(scope, key)`, never through user queries |
| `expires_at`, `locked_until` | Derivable from `created_at` (+24 h, +60 s); derivable values are never stored |

Audit is not lost: the business rows a request creates or changes carry the full standard audit columns.

## Deletion

**Business data is never hard-deleted.** Deleting means setting `deleted_at` and `deleted_by`.

| Column | Means |
|---|---|
| `deleted_at` | The row is deleted: hidden from the app, kept for history. No separate `is_deleted` boolean; `deleted_at IS NOT NULL` already says it. |
| `is_active` | A different fact: the thing still exists but is switched off. Only on tables where that state is real. |

**Rules**

- Unique constraints ignore deleted rows: `UNIQUE (email) WHERE deleted_at IS NULL`, so a deleted user's email can be reused.
- Normal reads never see deleted rows. This is enforced once in the repository layer (below), never by hand in each query.
- **Legal erasure:** when privacy law requires erasing a person's data (e.g. India's DPDP Act), the row is **anonymized** (name, email, phone wiped) instead of deleted, so references stay valid.

## Optimistic locking (`version`)

**Problem: lost updates.**

1. Admin A and Admin B both open product #7: `price = 100`, `version = 3`.
2. A changes the price to 120 and saves. The row becomes `version = 4`.
3. B, still on the old screen, changes the name and saves. Without a version check, B's save silently overwrites A's price back to 100.

**With `version`:** every update includes the version the user started from.

```sql
UPDATE products SET name = $1, version = version + 1
WHERE id = $2 AND version = 3   -- the version B loaded
```

The row is already at 4, so zero rows are updated, and the backend returns:

```json
{ "status": 409, "code": "VERSION_CONFLICT", "title": "Edited by someone else", "detail": "Reload and try again" }
```

B reloads, sees A's change and re-applies their own. Nothing is lost.

**API side:** GET responses include `"version"`; PUT and PATCH requests send it back in the body.

## Repository layer: written once

API handlers never write `deleted_at IS NULL`, version checks or audit columns themselves. One shared module per backend applies them to every table through the ORM.

| Concern | Implemented once as | Effect |
|---|---|---|
| Hide deleted rows | Default query filter | Every `SELECT` adds `WHERE deleted_at IS NULL` |
| Soft delete | Delete hook | `Delete()` becomes `UPDATE … SET deleted_at = now(), deleted_by = <user>` |
| Version check | Update hook | Every update adds `AND version = ?` and `version = version + 1`; zero rows → `VERSION_CONFLICT` |
| Audit columns | Create/update hook | Fills `created_by` / `updated_by` from the signed-in user in the request context |
| Public ID | Create hook | Generates `public_id` with the table's registered prefix |
| Public lookup | `GetByPublicID` per repository | Resolves `public_id → id` once, at the API edge |
| `updated_at` | Database trigger | Set on every update, whatever wrote the row |

Supported by the common ORMs: **Ent** (mixins, interceptors, hooks), **GORM** (built-in soft delete), **SQLAlchemy** (`with_loader_criteria`), **Prisma** (client extensions).

In a handler:

```go
user, err := repo.Users.GetByPublicID(ctx, "usr_7Kp…") // public → internal, once
users, err := repo.Users.List(ctx)   // deleted rows already excluded
err = repo.Users.Delete(ctx, id)     // a soft delete
err = repo.Users.Update(ctx, u)      // version checked automatically
```

Explicit opt-out, only where needed (admin trash view, audit):

```go
repo.Users.List(WithDeleted(ctx))
```

## Migrations per service

Each service owns its migrations, next to no one else's:

```
db/
├── identity/migrations/
├── billing/migrations/
└── orders/migrations/
```

- Each folder changes only its own schema and keeps its own Atlas history.
- With cross-schema foreign keys, a **dependency order** is fixed once (e.g. identity → billing → orders), and `db:migrate` runs the folders in that order.
- `db/` stays at the repository root, independent of the backend language.
