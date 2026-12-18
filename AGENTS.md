# Instructions for AI coding agents

This repository follows a written engineering baseline. Read before you change anything.

## Before writing code

1. Read [`docs/project/decisions.md`](docs/project/decisions.md): this project's choices (backend language, database topology, broker, gateway).
2. Read the [`docs/baseline/`](docs/baseline/README.md) documents that cover the change. Start from the index.
3. Check [`docs/project/deviations.md`](docs/project/deviations.md) for any rule this project knowingly breaks.

If the baseline and the project docs disagree, or a rule you need is missing or unclear, stop and ask. Do not guess.

## Rules that apply to every change

- **Contracts first.** Change `contracts/openapi.yaml` or `contracts/proto/` before the code, then run `bun run codegen`. Never hand-edit `gen/` or `packages/api-client`.
- **Never edit `docs/baseline/`** inside a project. Project choices go in `docs/project/`.
- **Never copy a shared definition.** `db/shared/` tables and contracts exist exactly once.
- **Read generated migrations** before committing them; never edit a merged migration.
- **No secrets** in code, logs, fixtures or frontends.
- Add only what the task needs: no speculative options, layers or "for later" code.

## Where things go

See [Repository layout → What goes where](docs/baseline/01-architecture/repo-layout.md#what-goes-where).

## Commands

See [Repository layout → Root commands](docs/baseline/01-architecture/repo-layout.md#root-commands). Before opening a pull request, run `bun run test:all`.
