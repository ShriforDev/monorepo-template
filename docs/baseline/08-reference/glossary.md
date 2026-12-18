# Glossary

## Frontend

| Term | Meaning |
|---|---|
| **TypeScript (TS)** | JavaScript with types. The language for all frontend and shared code. |
| **React** | Library for building UI from components. |
| **React DOM** | Renders React to HTML in a browser. |
| **React Native** | Renders React to native iOS and Android UI. |
| **Vite** | Dev server and bundler for the web app. |
| **Expo** | Toolkit around React Native: dev server, native APIs, routing, builds. |
| **EAS** | Expo Application Services: **Build** (binaries), **Submit** (to stores), **Update** (JS fixes over the air). |
| **Bun** | Package manager and script runner. Not a language. |
| **Workspace** | A package inside the monorepo (`apps/*`, `packages/*`) managed by Bun. |
| **Service** | One deployable backend unit in `backend/services/<service>/`, with its own Dockerfile, schema and migrations. |
| **Backend libs** | `backend/libs/<language>/`: shared backend code written once per language; never deployed alone. |
| **`contracts/`** | Folder of hand-written single sources: `openapi.yaml`, `prefixes.yaml`, `proto/`. |
| **`CODEOWNERS`** | GitHub file recording who owns each folder and contract; their review is required on changes. |

## API

| Term | Meaning |
|---|---|
| **OpenAPI** | Standard YAML format describing every API endpoint. |
| **Contract** | The OpenAPI file both sides agree on; the API's source of truth. |
| **Codegen** | Generating code from the contract. |
| **Server stub** | Generated backend interface and routing; you fill in the logic. |
| **Swagger UI** | Renders an OpenAPI file as interactive docs. |
| **S2S** | Service-to-service: calls between backend services, never from clients. |
| **gRPC** | Fast binary RPC protocol over HTTP/2, used for service-to-service calls. |
| **Protobuf (`.proto`)** | The contract language of gRPC: services, methods and messages. |
| **Buf** | Tool that lints `.proto` files, detects breaking changes and generates code. |
| **`gen/`** | Folder of code generated from `contracts/` that every service imports; never edited by hand. |
| **Domain (proto)** | What a gRPC contract is about (`users`, `invoices`); contracts are named by domain, not by service. |
| **Deadline** | The latest time a gRPC call may take before it is cancelled. |
| **Metadata (gRPC)** | Key-value headers on a gRPC call (auth token, `traceparent`, idempotency key). |
| **`ErrorInfo`** | Standard gRPC error detail; carries the same `code` strings as the public API. |
| **Interceptor** | Shared middleware that runs on every gRPC call (auth, tracing, logging, errors). |
| **Service token** | A per-service credential that proves which service is calling. |
| **Event** | A message saying something happened (`InvoicePaid`); consumers react in their own time. |
| **Broker** | The system that carries events between services: Kafka or NATS JetStream. |
| **Kafka** | High-volume event broker; topics, partitions, consumer groups. |
| **NATS JetStream** | Lightweight event broker; streams, subjects, durable consumers. |
| **Outbox** | Table where an event is saved in the same transaction as the change, so it is never lost. |
| **Relay** | Loop inside a service that publishes outbox rows to the broker in order. |
| **Inbox** | Table of events a consumer already handled; makes redelivered events harmless. |
| **Dead letter** | An event that failed after all retries; stored in `dead_letter_events` for review and replay. |
| **At-least-once delivery** | The broker may deliver an event more than once; never zero times. |
| **Envelope** | A wrapper object around every response (`{ success, data, error }`); not used. |
| **RFC 9457 (Problem Details)** | Internet standard for error bodies, sent as `application/problem+json`. |
| **Error code** | Stable `UPPER_SNAKE_CASE` string in an error that the frontend acts on. |
| **Idempotency key** | Client-generated UUID that makes retrying a POST safe: same key, same result, no duplicate. |
| **Cursor pagination** | Paging by an opaque pointer to the last item seen, not by page number. |
| **CSRF** | Cross-Site Request Forgery: another site triggering requests with your cookies. |

## Database

| Term | Meaning |
|---|---|
| **ORM** | Library for querying the database from code with types (e.g. Ent, SQLAlchemy). |
| **Migration** | A SQL file that changes the database schema, applied in order. |
| **Atlas** | Tool that generates migrations from an ORM schema and applies them. |
| **RLS** | Row-Level Security: Postgres rules that restrict which rows a query can see. |
| **Expand/contract** | Add the new thing first, remove the old thing later, so running versions never break. |
| **pgBackRest / WAL-G** | Postgres backup tools supporting point-in-time restore. |
| **Schema (Postgres)** | A named group of tables inside a database; one per service or module. |
| **Foreign key (FK)** | A column that must point to an existing row in another table. |
| **Cross-schema FK** | A foreign key from one schema's table to another schema's table; allowed only in a single database. |
| **One fact, one place** | Every fact is stored once; everything else refers to it by FK or derives it. |
| **Snapshot** | A value recorded as it was at a moment (e.g. `charged_amount`); a different fact from the current value. |
| **UUID v7** | A UUID that starts with a timestamp, so IDs sort by creation time. Used for internal `id`. |
| **Internal ID** | The `id` column: primary key for joins and FKs; never leaves the backend. |
| **Public ID** | The `public_id` column (e.g. `usr_7Kp2…`): the only identifier clients see. |
| **Prefix registry** | `contracts/prefixes.yaml`: maps every public ID prefix to its table; checked in CI. |
| **Soft delete** | Marking a row deleted (`deleted_at`) instead of removing it. |
| **Anonymize** | Wiping personal fields in a row instead of deleting it, for legal erasure. |
| **Optimistic locking** | Rejecting an update if the row changed since it was read, using a `version` column. |
| **Lost update** | One user's save silently overwriting another user's newer change. |
| **Repository layer** | The shared code between handlers and the ORM that applies filters and hooks to every query. |
| **System table** | A technical table (e.g. idempotency keys) exempt from standard columns and purged on a schedule. |
| **Shared system table** | A system table every service needs, defined once in `db/shared/` and generated into each service's schema. |
| **Desired state** | A file describing what the schema should look like; Atlas diffs it against the database to generate migrations. |
| **Scope (idempotency)** | Who sent a request: a user, a calling service, or `anonymous`; part of the idempotency key's identity. |

## Infrastructure

| Term | Meaning |
|---|---|
| **Gateway** | The single public entry point when there are 2+ services: routes paths, terminates HTTPS, checks the session once. |
| **Traefik** | Ready-made gateway/proxy with built-in Let's Encrypt and Docker support. |
| **Envoy** | High-performance proxy with strong HTTP and gRPC support; verbose config. |
| **Kong** | API management gateway on Nginx with plugins; heavier, some features paid. |
| **ALB** | AWS Application Load Balancer; spreads traffic across instances. Not used by default. |
| **Let's Encrypt** | Free, auto-renewing HTTPS certificates. |
| **CDN** | Content Delivery Network: copies of files cached near users worldwide. |
| **S3** | AWS file storage; holds the web build. |
| **CloudFront** | AWS's CDN, placed in front of S3. |
| **Invalidation** | Telling CloudFront to drop cached copies after a deploy. |
| **EC2** | AWS virtual server; runs the backend container. |
| **Docker image** | A packaged, runnable copy of an app with everything it needs. |
| **ECR** | AWS registry that stores Docker images. |
| **Terraform** | Describes cloud resources as code; `terraform apply` creates them. |
| **GitHub Actions** | GitHub's CI/CD system; runs the workflows. |
| **Path filter** | Runs a workflow only when certain folders change. |

## Security and config

| Term | Meaning |
|---|---|
| **OIDC** | OpenID Connect: a standard for proving identity; lets CI get temporary AWS access. |
| **SSM Parameter Store** | Free encrypted key-value store in AWS Systems Manager. |
| **Secrets Manager** | Paid AWS service for secrets with automatic rotation. |
| **IAM** | AWS Identity and Access Management: who may do what. |
| **Session token** | Random string mapped to a user in the database; revocable instantly. |
| **JWT** | JSON Web Token: signed, self-contained user data; valid until it expires. |
| **`httpOnly` cookie** | A cookie JavaScript cannot read, so XSS cannot steal it. |
| **SecureStore** | Expo API for the iOS Keychain and Android Keystore. |
| **XSS** | Cross-Site Scripting: injected script running in your page. |
| **argon2id** | Recommended password-hashing algorithm. |
| **Twelve-Factor App** | Methodology for portable services; includes "config in env vars". |

## Observability

| Term | Meaning |
|---|---|
| **Observability** | Knowing when prod breaks, and why, from logs, metrics and traces. |
| **stdout** | Standard output: where a program prints. The backend logs there; Docker captures it. |
| **Log rotation** | Capping log files by size and count, deleting the oldest, so the disk never fills. |
| **Structured log** | A log line written as JSON with fixed fields, so it can be searched and filtered. |
| **Trace ID** | Unique ID for one request, carried through everything that request touches. |
| **`traceparent`** | W3C standard HTTP header that carries the trace ID between services. |
| **Span** | One timed step inside a trace (e.g. a single DB query). |
| **OpenTelemetry (OTel)** | Vendor-neutral standard and SDKs for producing traces, metrics and logs. |
| **OTel Collector** | Service that receives OTel data from apps and forwards it to storage. |
| **Exporter** | The part of the OTel SDK that sends data out; none is set when observability is off. |
| **Prometheus** | Time-series database that stores metrics (counts, rates, durations). |
| **Loki** | Log storage from Grafana Labs; keeps logs searchable across deploys. |
| **Tempo** | Trace storage from Grafana Labs; shows a request's timeline step by step. |
| **Grafana** | Dashboards and alerts on top of Prometheus, Loki and Tempo. |
| **RED metrics** | Per-endpoint request **R**ate, **E**rror percentage and **D**uration. |
| **Health endpoint** | `GET /health`: reports whether the app and database are reachable. |
| **Compose profile** | Named group of services in Docker Compose, started only when asked. |
