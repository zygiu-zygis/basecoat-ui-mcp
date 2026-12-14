---
paths:
  - "src/**"
  - "tests/**"
  - "scripts/**"
  - "package.json"
  - "server.json"
  - ".claude-plugin/**"
  - ".cursor-plugin/**"
---

# Basecoat UI MCP Pitfalls & Invariants

- **Canonical 22 tools in `ListTools`**: Keep `ListTools` to the exact 22 canonical tools; dispatch all `basecoat_*` and unprefixed aliases inside `CallTool` only. Never branch runtime tool output or schemas on `clientInfo.name` or private SDK `_requestHandlers`.
- **Strict Poka-Yoke input validation (`src/tools/tool-input.ts`)**: Reject unrecognized keys with `isError: true` and `Did you mean` suggestions instead of stripping unknown keys into accidental catalog dumps. Keep documented parameter aliases (`id`/`componentId`/`name`/`component`/`chartId`/`shellId`/`code`/`html`/`markup`) and `{}` catalog summaries explicit in schemas.
- **Dual UTF-8 byte budgets (`src/tools/budget.ts`)**: `get_component_details`, macro, and semantic packets MUST stay `<= 1999` UTF-8 bytes across all 71 components x 5 environments (`html`, `astro`, `react`, `vue`, `svelte`). Stage 1-4 synthesis tools (`compose_stack`, `get_chart_blueprint`, `page_architect`, `setup_config`, `quality_inspector`) use `DEFAULT_STAGE_MAX_BYTES = 24_000` via `toMCPJsonText`.
- **Executable bin & plugin manifest parity**: `npm run build` MUST `chmodSync('dist/server/stdio.js', 0o755)` because `tsc` strips `+x` (preventing `EACCES` on `npx` / linked bins). Every path in `.claude-plugin/plugin.json` and `.cursor-plugin/plugin.json` (`rules`, `skills`) MUST exist on disk and appear in `package.json` `files`.
- **Basecoat 1.4.5 contracts**: Use `class="btn"` with `data-variant` and `data-size` (`data-size="icon-sm"` for 32px icon buttons; pre-1.0 `btn-primary`/`btn-xs` require `basecoat-css/compat`). `sheet` is a distinct `<dialog class="sheet">` component wired by `basecoat-css/drawer` (never alias `sheet` -> `drawer`). Keep element resets inside `@layer base` and set `color-scheme: dark` on `.dark select`.
- **Authoritative catalogs (no clobber scripts)**: Refresh `src/registry/components.json` only via `scripts/sync.ts --ref <40-hex-sha>` and mirror local skills via `npm run sync:skills`. Never reintroduce hardcoded script blobs that overwrite `components.json` or `skills/`.
- **npm 12+ `npm pack --json`**: Returns an object keyed by package name (`{ "<pkg>": { files: [...] } }`) instead of an array - always normalize with `Array.isArray(parsed) ? parsed : Object.values(parsed)`.
- **Security audit after dependency bumps**: Run `npm audit fix && npm run release:audit` (`--omit=dev`) whenever upgrading `@modelcontextprotocol/sdk` or `zod` to patch transitive lockfile advisories.
- **Release & shell hygiene**: `npm publish` stages packages asynchronously (~3-5 min; re-running returns `409 Cannot publish over previously staged version` - poll `npm view` instead). `mcp-publisher` rejects `gho_*` OAuth tokens (`401`) and requires `ghp_*`/`github_pat_*` or interactive `mcp-publisher login github` after npm `latest` is live (`server.json` `description <= 100` chars). Never pipe test runs into `head`/`tail` without `set -o pipefail`.
- **Astro/SSR `{dynamic}` propagation & offline workflow guard**: When `src/tools/html.ts` normalizes JSX `{expr}` attributes to `"{dynamic}"`, every enum/ID validator in `src/tools/validate.ts` (`button-variant`, `button-size`, `data-macro-anchor`, `data-fsm-recipe`, `data-fsm-state`, `aria-controls`) MUST skip `'{dynamic}'`. Keep literal `https://` and `fetch(` strings out of Stage 1-4 workflow files (`page-architect.ts`, `rules-enforcer.ts`, `creative-director.ts`, `component-syntax.ts`, `quality-inspector.ts` - enforced by `tests/intent-workflow.test.ts`).
- **Pre-tool `secret-scan` commit hook**: Never chain `git add` and `git commit` in one shell call, and avoid literal object-property assignments named `tokens:` or `'api-keys':` in `src/tools/*.ts` (use neutral names such as `webhooks`), otherwise the workstation `secret-scan` hook blocks `git commit`.
- **CLI & live stdio daemon hygiene**: Verify builds via `npm run probe`, `basecoat-ui-mcp --version` (`-v`, exit `0`), `basecoat-ui-mcp --call <tool> '{}'` or `--inspect <dir|file|->` (supports up to `200` files in batch mode and `512 KiB` per file). Never `pkill` or `pgrep -f ... | kill` a live Antigravity `basecoat-ui-mcp` process (self-signals the subshell and drops IDE stdio MCP). Use `grep -rn` / `git grep` when `rg` is unavailable in sandbox shells.
- **Monorepo `projectRoot` auto-inference, dual-budget lists, & SDK typing**: Global stdio MCP processes often start in `$HOME`, so `filePath`/`filePaths` handlers MUST infer the enclosing `.git`/`pnpm-workspace.yaml`/`package.json` root from `targetAbs` when `projectRoot` is omitted. Keep single-item and `limit <= 60` list responses `<= MAX_DETAIL_BYTES` (`1999 B`) while routing batch `filePaths` and unpaginated `list: true` through `DEFAULT_STAGE_MAX_BYTES` (`24_000 B`). In `@modelcontextprotocol/sdk@1.32.2`, `client.callTool()` types `content` as `unknown` under strict `tsc`.
