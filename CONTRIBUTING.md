# Contributing to NFT Forge

Thanks for your interest. NFT Forge is a security-sensitive desktop app
that ships generated artwork to real chains, so we keep the bar high.

## Ground rules

1. **No secrets in commits.** `.env`, generated assets, and logs are
   gitignored. Run `git status` before committing.
2. **Strong typing only.** No `any` in core code without a justifying
   comment. All public functions in `core/` must have explicit types.
3. **Schema-first.** When you add a new persisted field, update the
   matching JSON Schema in `core/src/schemas.ts` and add a test.
4. **Determinism.** Anything that affects rendered output must be
   deterministic given a project + seed. If you introduce randomness,
   it must go through the seeded RNG in `core/src/dna/dna.ts`.
5. **No silent failures.** Every error path must either throw a typed
   error or be reported through the job system. No empty `catch {}`.

## Dev setup

```bash
npm install
cp .env.example .env
npm run lint
npm test
npm run cli -- validate --project ./examples/demo-project
```

## Tests

- Core engine tests live in `core/tests/`.
- Run with `npm test`.
- New rules-engine, DNA, path-sanitization, and export features must
  ship with tests.

## Pull requests

- Branch from `main`.
- Keep PRs focused. Refactors and features should be separate PRs.
- Include a short summary of what changed and why.
- CI must pass: lint, typecheck, tests.

## Commit style

Conventional Commits encouraged but not enforced:
`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
