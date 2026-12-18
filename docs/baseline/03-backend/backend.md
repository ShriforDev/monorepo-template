# Backend

> **Status:** Adopted

## Decision

The backend may be written in **any language**, provided clients never depend on it directly.
The [API contract](../02-api/api-contract.md) is the only link between backend and clients, so replacing a service means rewriting its folder alone.

## Structure

```
backend/
├── services/            # always exists, even with one service
│   └── <service>/       # one deployable service: Dockerfile, toolchain, code
└── libs/
    └── <language>/      # shared backend code, written once per language
```

- `backend/services/` exists in **every** project. A single-service project and a multi-service project have the same shape; adding a service means adding a folder.
- `backend/libs/<language>/` holds code every service in that language needs: repository layer (soft delete, version checks, audit columns, public IDs), idempotency middleware, gRPC interceptors, trace middleware, logging, config loading. It is never deployed alone.
- The service name is used everywhere: `backend/services/identity/`, `db/identity/`, schema `identity`, database user `identity`, image `identity`.

## What every service must provide

| Requirement | Why |
|---|---|
| Implements its operations of `contracts/openapi.yaml` through generated server stubs | Keeps the service and the contract in step |
| Its own toolchain inside its folder (`go.mod`, `pyproject.toml`, `pom.xml`, …) | Bun only manages TypeScript |
| A `Dockerfile` | Infra and deploys treat every language the same way |
| Standard commands for dev, test, lint and build, wrapped by root scripts or a `Makefile` | Same workflow in every project |
| Its own CI job, triggered only when its folder changes | Fast, isolated pipelines |
| Reads all config from environment variables | Portable across environments and clouds |

## Which language when

| Language | Use when |
|---|---|
| **Go** | Default. Fast, a single binary, simple deploys, strong OpenAPI tooling. |
| **TypeScript** (Hono on Bun) | Small apps, or one language everywhere. Zod types can be shared directly. |
| **Python** (FastAPI) | AI/ML or data-heavy work. |
| **Java / Kotlin** (Spring) | The team or client expects an enterprise JVM stack. |

## Rules

- Start with one service, built as a **modular monolith**.
- Add a service, in any language, only for a real need. It plugs in the same way: `backend/services/<service>/`, own Dockerfile, own schema and migrations, a `CODEOWNERS` entry.
- Services talk to each other over **gRPC**, with contracts in `contracts/proto/`. See [Service-to-service communication](../02-api/service-to-service.md).
- Cross-cutting behaviour lives in `backend/libs/<language>/`, never re-implemented per service.
- Authorization is enforced in the backend on every request. See [Authentication](../06-standards/auth.md).
