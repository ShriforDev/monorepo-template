## What and why

<!-- What does this change do, and why is it needed? Link the issue if there is one. -->

## Checklist

- [ ] Ran `bun run test:all` locally (unit + database tests)
- [ ] Contracts changed first (`contracts/`), then `bun run codegen`
- [ ] Generated migrations read before committing (no accidental drops)
- [ ] No secrets, tokens or personal data in code, logs or fixtures
- [ ] `docs/project/` updated if a project decision or deviation changed
