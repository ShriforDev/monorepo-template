# Testing

> **Status:** Adopted

## Decision

Keep testing simple. **CI runs unit tests only.** Database tests run **locally** before a PR.
No browser or device end-to-end suites (Playwright, Maestro).

## What runs where

| Where | What |
|---|---|
| **CI** (every PR, fast) | Format, lint, typecheck · **unit tests** (backend logic, shared `packages/`, important frontend hooks and helpers) · codegen drift check |
| **Local** (before opening a PR) | **Database tests** against Postgres in Docker (`infra/local`) · migration checks against a real database · manual testing of the changed flow on web and phone |

CI needs no Docker, database or browser, so it stays fast and cheap.

## Keeping them apart

- Tag database tests so CI skips them. In Go: guard with `testing.Short()` and run `go test -short ./...` in CI. Other languages use an equivalent tag or marker.
- Two root commands:

| Command | Runs | Used by |
|---|---|---|
| `bun run test` | Unit tests | CI |
| `bun run test:all` | Unit + database tests | Developers, before a PR |

## Rules

- Every bug fix includes a test that would have caught it.
- Unit tests never touch the network, the database or files. A test that needs them is a database test and runs locally.
- A flaky test is fixed or deleted, never re-run until it passes.
- Tests create their own data and never use shared or prod data.
- The PR template includes a checkbox: **"Ran `test:all` locally."**

## Known trade-off

Database bugs (bad SQL, broken migrations, RLS mistakes) can reach staging if someone skips `test:all`.
**If that happens:** add only the migration check back to CI. It takes about a minute.
