# Basecoat UI MCP Operations Runbook

Maintainer operational procedures for `@intellmedia/basecoat-ui-mcp`. All runtime operations are offline; only explicit maintainer sync and publication commands touch the network.

## 1. Local Verification Gate

Run the full verification suite before any merge or release:

```sh
npm run check
```

`npm run check` executes in order:
1. `npm run typecheck` (`tsc -p tsconfig.check.json`)
2. `npm run compile:semantics:check` (verifies `src/semantics/semantics.snapshot.json`)
3. `npm run compile:blocks:check` (verifies `src/macros/registry.snapshot.json`)
4. `npm run test:integrity` (`node scripts/verify-catalog-counts.mjs`)
5. `npm test` (builds `dist/`, applies `0o755` to `dist/server/stdio.js`, runs `node --import tsx --test tests/*.test.ts` including `no-network.test.ts` and `package-contract.test.ts`)
6. `git diff --check origin/main`

Verify package contents, stdio consumer surface, local skills, and dependency advisories:

```sh
npm run probe
npm run sync:skills:check
npm pack --dry-run --json --ignore-scripts
npm run release:audit
node --import tsx scripts/release-check.ts --phase=pre-release
mcp-publisher validate
```

Refresh local Antigravity/Claude/Cursor mirrors from the repo skill vault with `npm run sync:skills`.

## 2. Snapshot Compilation (Authoring Only)

- **Semantics & FSMs**: Edit `src/semantics/fixtures.ts`, run `npm run compile:semantics`, then verify with `npm run compile:semantics:check`.
- **Macro Blocks & Recipes**: Edit `src/macros/authoring/`, run `npm run compile:blocks`, then verify with `npm run compile:blocks:check`.
- **Local shadcn Import**: Run `npm run import:blocks -- --item=<path> --mapping=<path> --lock=<path> --dry-run`. Never supply URLs; unknown/unsupported runtime dependencies emit diagnostics instead of guesses.

## 3. Pinned Upstream Basecoat Refresh

The only supported network-enabled authoring command is `sync`:

```sh
node --import tsx scripts/sync.ts --ref <40-character-commit-sha>
```

Check against the existing snapshot without writing using `--check`. Sync validates schema, exports, `THIRD_PARTY_NOTICES.md` license parity, UTF-8 byte budgets across all 71 curated components, and refuses version downgrades.

Do not run these two old generators:

- `scripts/ingest-shadcn-blocks.mjs` fetches `ui.shadcn.com` to regenerate the macro authoring blocks and recipes. It is broken: with the network off it stops on the 1200-character fragment cap before it writes anything.
- `scripts/build-catalogs.mjs` replaces the 62 stacks in `component-stacks.json` with its own 41.

## 4. Runtime & Host Project Troubleshooting

- **Project root precedence**: `--project-root` CLI flag > `BASECOAT_PROJECT_ROOT` env var > enclosing `.git`/`pnpm-workspace.yaml`/`package.json` root inferred from explicit `filePath`/`filePaths` > process launch directory (`process.cwd()`).
- **Host files**: `DESIGN.md` (read-only, max 6,000 UTF-8 bytes), optional `.basecoat/rhythm.json` (read-only, max 65,536 UTF-8 bytes), and explicit `filePath`/`filePaths` audit targets (`<= 256 KiB` for `validate_composition`, `<= 512 KiB` for `basecoat_quality_inspector`) enforce `realpath` containment inside the resolved root (with workspace-root `ceilingAbs` fallback and sanctioned scratch support: Antigravity `brain/*/scratch/` and `ANTIGRAVITY_SCRATCH_DIR`) and refuse symlinks (`O_NOFOLLOW`), `..` traversal, and oversized or non-regular files.
- **Session store**: Macro sessions persist exclusively under `<project-root>/.basecoat/designer/`.
- **Binary permissions**: `npm run build` enforces `chmod 0o755` on `dist/server/stdio.js` so `npx` and global bin invocations execute directly.

## 5. Publication Gates

Each external write (`git push` / tag / GitHub Release, `npm publish`, `mcp-publisher publish`, directory PRs) requires explicit operator approval. Follow the full checklist and evidence procedure in [docs/runbooks/release-process.md](runbooks/release-process.md).

- Run `npm publish --access public` from inside `/var/home/zygis/@github/basecoat-ui-mcp` (`cd ... && npm publish`), never via `npm --prefix` from another working directory (avoids npm `prerelease` manifest lookup crash).
- Always run `npm run sync:skills && npm run sync:skills:check` before committing changes under `skills/`.
- In `src/data/catalog/component-stacks.json`, shell stacks carry `"category": "shell-stacks"` (never assume `"shells"`).
- Never put literal `http://` or `https://` URLs anywhere in `src/**/*.ts` (including Zod `.describe()` strings or comments; `tests/prompts-and-templates.test.ts` rejects them - use `scheme://example.com` in schema examples).
- `runCreativeDirector` slices `creative-principles.json` per category (`groupGuide(..., 6)`) and `typography` returns `{ ladder, opticalRules }` - keep high-priority principles within the top 6 items of each category and typography rules in `opticalRules`.
- When `mcp-publisher` JWT expires (`401`) and the agent browser is signed out of GitHub, run `cd /var/home/zygis/@github/basecoat-ui-mcp && mcp-publisher login github && mcp-publisher publish` (or `wl-copy` the 8-char device code + `xdg-open https://github.com/login/device` for one-click operator approval).
