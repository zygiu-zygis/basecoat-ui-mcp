# AGENTS CONTRACT: basecoat-ui-mcp
Zone: platform
OpenViking project: `basecoat-ui-mcp`
Code graph project: see `.claude/rules/session-project-binding.md` (`var-home-zygis-src-basecoat-ui-mcp`).

## Repo Verification
- Run `npm run check` (`typecheck`, `compile:semantics:check`, `compile:blocks:check`, `test:integrity`, `test`, `git diff --check origin/main`) and `npm run sync:skills:check` after edits (sync mirrors with `npm run sync:skills` after editing `skills/`).
- Keep all tests under `tests/`. Do not spawn Playwright/headless-browser loops inside `tests/`.
- In pre-commit hooks, keep `git add` and `git commit` as separate commands and avoid `tokens:`/`'api-keys':` literal TS object keys. Run `npm publish --access public` from inside the repo root (never `npm --prefix ... publish`).
- Operational procedures, sync, compilation, and release gates: see [docs/RUNBOOK-OPS.md](docs/RUNBOOK-OPS.md).
