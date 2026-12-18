# Service-to-Service Communication

> **Status:** Adopted

## Decision

| Traffic | Protocol | Contract |
|---|---|---|
| Client → backend (web, mobile) | REST + JSON | `contracts/openapi.yaml` — see [API contract](api-contract.md) |
| Service → service (internal) | **gRPC** | `contracts/proto/<domain>/v1/*.proto` |

Browsers and mobile apps cannot call gRPC directly, so the public API stays REST. Internal calls use gRPC for its strict contracts, speed and built-in deadlines.

**Scope:** this document covers calls **between services only**. Modules inside one service share its process and database and never call each other over the network.

## When a service-to-service call is needed

The database topology is chosen once, at project start (see [Schema conventions](../04-database/schema-conventions.md#database-topology-and-foreign-keys)). It decides how a service reaches another service's data.

| Topology | Read another service's data | Write another service's data |
|---|---|---|
| **Single database** | **Join** (cross-schema FKs and joins allowed) | **gRPC** call to the owning service |
| **Separate databases** | **gRPC** call to the owning service | **gRPC** call to the owning service |

### Always true

- A service writes **only its own schema** directly.
- Writes to another service's data always go through that service's gRPC API, so its validation, version checks, audit columns, public ID generation and side effects are never bypassed.
- Services refer to each other's records by **public ID** whenever databases are separate.
- **Never keep a copy** of another service's data. Ask the owner (one fact, one place).

### Enforced by database permissions

Each service connects with its **own database user**:

| Permission | Single database | Separate databases |
|---|---|---|
| Own schema | Read + write | Read + write |
| Other services' schemas | **Read only** | No access |

A wrong cross-service write is impossible, not just discouraged.

### Boundary check

Cross-service **writes should be rare**. With well-drawn boundaries, almost every write goes to the service's own schema. If two services constantly write each other's data, they are one service: merge them into one service with two modules.

## Contracts

### One file, generated everywhere

Each contract exists **exactly once**, in `contracts/proto/`, and is **never** copied into a service folder.

```
contracts/
├── buf.yaml                        ← lint and breaking-change rules
├── buf.gen.yaml                    ← code generation targets
└── proto/
    ├── users/v1/users.proto        ← the only copy
    └── invoices/v1/invoices.proto
gen/
├── go/users/v1/...                 ← generated, never edited by hand
└── python/users/v1/...
```

**Named by domain, not by service.** The folder and package are named after what the API is about (`users`, `invoices`), not after the service that runs it. Callers import `users.v1` and never depend on which service serves it; if `users` moves to another service, nothing changes for them. Which service owns each contract is recorded once, in `CODEOWNERS`.

**How one file serves both sides** (example: billing calls users, served by identity):

1. Write the contract once: `contracts/proto/users/v1/users.proto`.
2. `bun run codegen` runs `buf generate`, producing `gen/go/users/v1/`.
3. Both services import the **same generated package**:

```go
// backend/services/identity — serves the calls
import usersv1 "myapp/gen/go/users/v1"
usersv1.RegisterUsersServiceServer(server, &impl{})

// backend/services/billing — makes the calls
import usersv1 "myapp/gen/go/users/v1"
user, err := usersClient.GetUser(ctx, &usersv1.GetUserRequest{PublicId: "usr_7Kp…"})
```

A change is made once in the `.proto` file; `codegen` updates both sides; `buf breaking` stops it in CI if it would break a caller.

The same pattern applies across the repository: one hand-written source in `contracts/`, generated code, imported everywhere.

| Contract | Single source | Generated into |
|---|---|---|
| Public API | `contracts/openapi.yaml` | `packages/api-client` + server stubs |
| Public ID prefixes | `contracts/prefixes.yaml` | Constants per backend language |
| Service-to-service | `contracts/proto/<domain>/v1/*.proto` | `gen/<language>/` |

### Example

```protobuf
syntax = "proto3";

// contracts/proto/users/v1/users.proto
package users.v1;

service UsersService {
  rpc GetUser(GetUserRequest) returns (User);
  rpc GetUsers(GetUsersRequest) returns (GetUsersResponse);   // batch
  rpc DeactivateUser(DeactivateUserRequest) returns (User);
}

message GetUserRequest  { string public_id = 1; }
message GetUsersRequest { repeated string public_ids = 1; }
message GetUsersResponse { repeated User users = 1; }

message DeactivateUserRequest {
  string public_id = 1;
  int32  version   = 2;   // optimistic locking, as in the public API
}

message User {
  string public_id = 1;
  string name      = 2;
  string email     = 3;
  bool   is_active = 4;
  int32  version   = 5;
}
```

### Tooling: Buf

| Command | Purpose |
|---|---|
| `buf lint` | Style and naming rules |
| `buf breaking` | **Fails if a change would break existing callers** |
| `buf generate` | Generates code for every language |

### Contract rules

- Path and package match: `contracts/proto/users/v1/` ↔ `package users.v1`.
- Packages are versioned. A breaking change means a new `v2` package, never an edit that breaks `v1`.
- Field numbers are never reused or renumbered. Removed fields are marked `reserved`.
- Messages carry **public IDs only**. Internal `id` never appears in a contract.
- Lists are fetched with **batch methods** (`GetUsers(public_ids)`), never one call per row.
- `gen/` is committed. CI regenerates it and fails if it differs.
- Never copy a `.proto` file into a service folder, and never hand-edit `gen/`.

## Errors

gRPC has its own status codes. The **same `code` strings** used in the public API travel with them, so the whole system speaks one error vocabulary.

| Situation | gRPC status | `code` (in `ErrorInfo.reason`) | Public API result |
|---|---|---|---|
| Record not found | `NOT_FOUND` | `USER_NOT_FOUND` | `404` |
| Invalid input | `INVALID_ARGUMENT` | `VALIDATION_FAILED` | `422` |
| Version conflict | `ABORTED` | `VERSION_CONFLICT` | `409` |
| Not allowed | `PERMISSION_DENIED` | `FORBIDDEN` | `403` |
| Owner down or overloaded | `UNAVAILABLE` | `SERVICE_UNAVAILABLE` | `503` |
| Deadline passed | `DEADLINE_EXCEEDED` | `TIMEOUT` | `503` |
| Bug | `INTERNAL` | `INTERNAL_ERROR` | `500` |

- The `code` is attached with gRPC's standard `ErrorInfo` detail.
- When a gRPC error reaches the public API, it is converted to the RFC 9457 shape at the edge (see [API conventions](api-conventions.md)).
- Internal details (stack traces, SQL) never cross a service boundary.

## Reliability

| Rule | Detail |
|---|---|
| **Deadline on every call** | Default 2 seconds. A call without a deadline is a bug. Deadlines propagate: a downstream call never outlives the original request. |
| **Retries** | Only for reads, or writes carrying an idempotency key in metadata. At most 2 retries with backoff. |
| **Idempotency** | Side-effecting RPCs accept `idempotency-key` metadata and follow the same rules as the public API. |
| **Owner unavailable** | Fail fast with `UNAVAILABLE`; the public API returns `503`. Never hang. |
| **No cross-service transactions** | A call is not part of the caller's database transaction. Write your own data and call the owner in an order that can be retried safely; if the call fails, retry or undo your own change. |

## Security

- gRPC ports are reachable **only inside the private network**, never public.
- Each service has its **own service token**, stored in SSM Parameter Store and sent as `authorization` metadata.
- The receiving service checks the token on every call and knows **which service** is calling.
- Each service may call only the methods it needs; the owner keeps an allow-list per caller.

## Observability

- The OpenTelemetry gRPC interceptor propagates `traceparent` in metadata, so one request is followed across services with the same trace ID.
- Every call is logged with caller service, method, status and duration.
- With the full observability stack on, gRPC calls appear as spans in the trace timeline. See [Observability](../06-standards/observability.md).

## Written once: interceptors

Cross-cutting behaviour lives in a shared set of **interceptors** per backend. Service code never repeats it.

| Interceptor | Side | Does |
|---|---|---|
| Auth | Server | Verifies the service token and caller allow-list |
| Deadline | Client | Applies the default deadline when none is set |
| Tracing | Both | Propagates `traceparent`, records spans |
| Logging | Both | Logs method, caller, status, duration |
| Errors | Server | Maps domain errors to gRPC status + `ErrorInfo` |
| Retry | Client | Retries only safe calls, with backoff |
