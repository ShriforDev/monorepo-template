# Monorepo Template

A starting point for products that span **web, iOS, Android and any backend language**, with the engineering standards built in.

| Layer | Choice |
|---|---|
| Web | TypeScript + React + Vite |
| Mobile (iOS + Android) | TypeScript + React Native + Expo |
| Shared frontend code | TypeScript packages, Bun workspaces |
| Backend | Any language, one folder per service in `backend/services/` |
| Public API | OpenAPI contract (`contracts/openapi.yaml`), generated client and server stubs |
| Service-to-service | gRPC; events via Kafka or NATS JetStream with outbox and inbox |
| Database | PostgreSQL, plain SQL migrations (Atlas), one schema per service |
| Hosting | AWS: S3 + CloudFront (web), Docker on EC2 (backend), EAS (mobile), Terraform |

The standards live in [`docs/baseline/`](docs/baseline/README.md). Start there.

## What is included

| Path | Contents |
|---|---|
| `docs/baseline/` | The standards, versioned (`VERSION`, `CHANGELOG.md`) |
| `docs/project/` | Blank forms: project decisions and deviations |
| `contracts/` | OpenAPI with the shared error, pagination and idempotency components; prefix registry; Buf config |
| `db/shared/` | Shared system tables as plain SQL: `idempotency_keys`, `outbox_events`, `inbox_events`, `dead_letter_events`, plus `set_updated_at()` |
| `apps/web/` | React + Vite web app: one screen that calls `/health` through the API client |
| `apps/mobile/` | React Native + Expo app (Expo Router, EAS profiles): the same screen |
| `packages/api-client/` | Typed API client generated from `contracts/openapi.yaml` |
| `infra/local/` | Postgres 18 for local development |
| `scripts/` | Prefix registry check, with tests |
| `.github/` | CI workflow, CODEOWNERS, pull request template |
| `AGENTS.md` | Instructions for AI coding agents |

Empty folders (`backend/`, `gen/`, `infra/terraform/`, …) mark where code goes; see [Repository layout](docs/baseline/01-architecture/repo-layout.md).

**Not included, by design:** installed packages (no `node_modules`, no `bun.lock`), feature code, backend code in any language, shared backend libraries, deploy workflows and Terraform modules. These depend on project choices and are written per project, following the baseline.

## Requirements

[Bun](https://bun.sh), [Docker](https://www.docker.com), Git. Each backend language brings its own toolchain.

## Dependencies

Every dependency is pinned to an exact, stable version that had been public for at least 7 days when the template was released. `bunfig.toml` enforces the same 7-day minimum on every install, CI pins its actions by commit SHA, and CI fails on known high or critical vulnerabilities (`bun audit`). Update versions deliberately, one change at a time.

## Starting a new project

```sh
gh repo create <name> --template ShriforDev/monorepo-template --private --clone
cd <name>
cp .env.example .env
bun install        # first install: commit the bun.lock it creates
bun run codegen
bun run infra:up
bun run dev:web    # or: bun run dev:mobile
```

Then:

1. **Fill in [`docs/project/decisions.md`](docs/project/decisions.md)** before writing code: backend language, services, database topology, broker, gateway.
2. Rename the workspace in `package.json` (`"name"`) and the Compose project in `infra/local/compose.yaml` (`name:`).
3. Set the real owners in `.github/CODEOWNERS`.
4. Keep the apps you need in `apps/`; delete the others. Rename them (`app.json` and `eas.json` in `apps/mobile`).
5. Add the first service in `backend/services/<service>/` with its `Dockerfile`, and `db/<service>/migrations/`. Include `db/shared/*.sql` in its Atlas schema. Add its `db:*` root scripts and its CI job.
6. When the first `.proto` file is added: add its targets in `contracts/buf.gen.yaml`, then run `buf dep update` in `contracts/` and commit `buf.lock`.

## Updating the baseline in a project

`docs/baseline/` is read-only inside a project. To move to a newer baseline version:

```sh
git clone --depth 1 --branch v<version> https://github.com/ShriforDev/monorepo-template.git ../baseline-tmp
rm -rf docs/baseline && cp -r ../baseline-tmp/docs/baseline docs/baseline && rm -rf ../baseline-tmp
```

Review the diff and [`CHANGELOG.md`](docs/baseline/CHANGELOG.md) in a pull request. Improvements to a standard are made in this template repository, released with a new tag, then synced.

## Releasing the template

1. Change the standards or skeleton files.
2. Bump [`docs/baseline/VERSION`](docs/baseline/VERSION) and add an entry to [`CHANGELOG.md`](docs/baseline/CHANGELOG.md).
3. Tag the release: `git tag v<version> && git push --tags`.

## License

[MIT](LICENSE)
