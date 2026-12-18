# Repository Layout

> **Status:** Adopted

One repository holds every part of a product: web, mobile, backend services, contracts, database, infrastructure and docs.
**The layout is identical for every project**, whether it has one backend service or many. Growing means adding a folder, never restructuring.

JavaScript/TypeScript code is managed by Bun workspaces; every other language keeps its own toolchain in its own folder.

## Structure

```
<project>/
├── apps/
│   ├── web/                          # React + Vite (TypeScript)
│   └── mobile/                       # Expo — one app for iOS and Android
│       └── eas.json                  # build profiles: development, preview, production
│
├── packages/                         # shared TypeScript for web + mobile
│   ├── api-client/                   # generated from contracts/openapi.yaml
│   ├── domain/                       # types, constants, zod validation
│   └── i18n/                         # translations
│
├── backend/
│   ├── services/                     # always exists, even with one service
│   │   ├── identity/                 # one folder per deployable service, any language
│   │   │   ├── Dockerfile
│   │   │   └── ...                   # own toolchain (go.mod, pyproject.toml, …)
│   │   └── billing/
│   │       ├── Dockerfile
│   │       └── ...
│   └── libs/                         # shared backend code, written once per language
│       ├── go/                       # repository layer, idempotency, interceptors, logging, config
│       └── python/                   # only if a Python service exists
│
├── contracts/                        # every single source that other parts depend on
│   ├── openapi.yaml                  # public REST API
│   ├── prefixes.yaml                 # public ID prefix registry
│   ├── buf.yaml                      # proto lint + breaking-change rules
│   ├── buf.gen.yaml                  # proto code generation targets
│   └── proto/                        # internal gRPC, named by domain
│       ├── users/v1/users.proto
│       └── invoices/v1/
│           ├── invoices.proto        # gRPC service
│           └── events.proto          # events of the domain
│
├── gen/                              # generated from contracts/ — never hand-edited
│   ├── go/
│   └── python/
│
├── db/
│   ├── shared/                       # shared system tables, defined once
│   │   ├── idempotency_keys.sql
│   │   ├── outbox_events.sql
│   │   ├── inbox_events.sql
│   │   └── dead_letter_events.sql
│   ├── identity/migrations/          # one folder per service (= its schema)
│   ├── billing/migrations/
│   └── seeds/                        # demo and dev data
│
├── infra/
│   ├── local/                        # Docker Compose for local development
│   ├── gateway/                      # only with 2+ services and a ready-made gateway: its config
│   ├── observability/                # optional: OTel Collector, Prometheus, Loki, Tempo, Grafana
│   ├── deploy/
│   │   └── compose.prod.yaml         # how EC2 runs the backend images
│   └── terraform/
│       ├── modules/                  # web, backend, database
│       ├── envs/
│       │   ├── staging/
│       │   └── prod/
│       └── bootstrap/                # one-time: Terraform state bucket
│
├── docs/
│   ├── baseline/                     # these standards; read-only inside a project
│   └── project/                      # this project's decisions and deviations
├── scripts/                          # repository checks run by CI (e.g. prefix registry)
├── .github/
│   ├── workflows/                    # ci, deploy-web, deploy-backend, deploy-mobile, terraform
│   ├── CODEOWNERS                    # who owns which service, contract and folder
│   └── pull_request_template.md
├── AGENTS.md                         # instructions for AI coding agents
├── .env.example                      # every env var, with fake values (committed)
├── package.json                      # Bun workspaces + root scripts
└── bun.lock
```

## Top-level folders

| Folder | Holds | Rule |
|---|---|---|
| `apps/` | Client applications | Web and mobile only |
| `packages/` | Shared TypeScript for the apps | Never imports from `apps/` |
| `backend/services/` | Deployable backend services | One folder per service, each with its own `Dockerfile` |
| `backend/libs/` | Shared backend code, per language | Never deployed alone; imported by services |
| `contracts/` | Single sources that several parts depend on | Hand-written; everything else is generated from them |
| `gen/` | Code generated from `contracts/` | Never edited by hand; committed; checked for drift in CI |
| `db/` | Migrations, shared table definitions, seeds | One migration folder per service |
| `infra/` | Local stack, observability, deploy config, Terraform | No application code |
| `docs/baseline/` | These standards, at a fixed version | Never edited inside a project; changed in the template and synced |
| `docs/project/` | This project's decisions and deviations | Written by the project |
| `scripts/` | Repository checks run by CI | Language-neutral; no application code |

## Services

- `backend/services/` **always exists**, even when a project has a single service. A single-service project and a multi-service project have the same shape.
- Each service folder is one deployable unit: its own `Dockerfile`, toolchain and code.
- **One service name, used everywhere:**

| Where | Example |
|---|---|
| Service folder | `backend/services/identity/` |
| Migrations | `db/identity/migrations/` |
| Database schema | `identity` |
| Database user | `identity` |
| Docker image | `identity` |
| CI path filter | `backend/services/identity/**` |

Service names are lowercase, one word where possible.

## Contracts

`contracts/` holds every **hand-written single source** that more than one part of the repository depends on. Everything derived from it is generated.

| Single source | Generated into | Used by |
|---|---|---|
| `contracts/openapi.yaml` | `packages/api-client` + server stubs | Web, mobile, backend services |
| `contracts/proto/<domain>/v1/*.proto` | `gen/<language>/` | gRPC: the serving service and its callers; events: publisher and consumers |
| `contracts/prefixes.yaml` | Constants per backend language | Repository-layer create hooks |

- gRPC contracts are named **by domain** (`users`, `invoices`), not by service, so callers never depend on which service serves them. Ownership is recorded in `CODEOWNERS`.
- Each contract exists **exactly once**. It is never copied into a service folder.

## What goes where

| Change | Location |
|---|---|
| Web screen | `apps/web/src` |
| Mobile screen | `apps/mobile/src/app` (Expo Router) |
| Shared type or validation | `packages/domain` |
| Translation | `packages/i18n` |
| Public API endpoint | `contracts/openapi.yaml` first, then the service code |
| Service-to-service method | `contracts/proto/<domain>/v1/*.proto`, then `bun run codegen` |
| New event | `contracts/proto/<domain>/v1/events.proto`, then `bun run codegen` |
| New table's public ID prefix | `contracts/prefixes.yaml` |
| Table or column | ORM schema in `backend/services/<service>/`, then `bun run db:diff` into `db/<service>/migrations` |
| Shared system table | `db/shared/` |
| Code every service in a language needs | `backend/libs/<language>/` |
| Second service added | A gateway: own code in `backend/services/gateway/`, or ready-made config in `infra/gateway/` (developer's choice) |
| New backend service | `backend/services/<service>/` + `db/<service>/migrations/` + `CODEOWNERS` entry |
| Cloud resource | `infra/terraform` |
| Pipeline | `.github/workflows` |

## Root commands

All commands run from the repository root. Root scripts may call any language: `bun run db:diff`, for example, runs the backend's own migration tool.

Commands marked **Template** ship with the template and delegate to every workspace that defines the same script. Commands marked **Project** depend on the backend language and are added with the first service, under these exact names.

| Command | Does | Provided by |
|---|---|---|
| `bun install` | Install all JS/TS workspaces | Template |
| `bun run dev:web` | Start the web app | Template |
| `bun run dev:mobile` | Start the Expo dev server | Template |
| `bun run infra:up` / `infra:down` | Start / stop local Postgres (Docker) | Template |
| `bun run codegen` | Regenerate everything from `contracts/`: API client and server stubs, gRPC code, prefix constants | Template (extended per language) |
| `bun run check:prefixes` | Validate `contracts/prefixes.yaml` and its coverage of the migrations | Template |
| `bun run test` | Unit tests (what CI runs) | Template |
| `bun run test:all` | Unit + database tests (run locally before a PR) | Template |
| `bun run typecheck` | Typecheck every workspace | Template |
| `bun run lint` | Lint every workspace | Template |
| `bun run format` / `format:check` | Format, or check formatting of, every workspace | Template |
| `bun run db:diff <name>` | Generate migrations from the ORM schemas and `db/shared/` | Project |
| `bun run db:migrate` | Apply migrations, service by service, in dependency order | Project |
| `bun run db:seed` | Load demo data | Project |
| `bun run events:replay` / `events:discard` | Replay or discard dead-lettered events | Project |

## Rules

- Start with one service, built as a modular monolith. Add a service only for a real need (e.g. a Python AI worker).
- Each service keeps its own toolchain in its own folder; Bun does not manage it.
- A change in `backend/libs/<language>/` rebuilds every service in that language.
- Do not add a README per folder; update the root README or `docs/project/`.
- Every workspace must have a real `typecheck` script. A script that only prints a message is not allowed.
