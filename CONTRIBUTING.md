# Contributing to Basecoat UI MCP

Contributions are welcome. This server is designed as a deterministic, offline-first Model Context Protocol server (`stdio` only, zero runtime network access).

## Development Setup

- Requires Node.js `>=22.14.0` and npm.
- Install dependencies cleanly:

```sh
npm ci
```

- Build and run the full verification suite before opening a pull request:

```sh
npm run check
npm run probe
npm run sync:skills:check
```

## Non-Negotiable Architecture Invariants

1. **Zero runtime network calls**: All tool handlers, validators, and resources run 100% offline. `tests/no-network.test.ts` enforces zero network imports or calls under `src/`.
2. **Bounded JSON responses**:
   - Component, macro, and semantic lookup tools must fit within `<= 1,999` UTF-8 bytes (measured on the full serialized `CallToolResult`).
   - Stage 1-4 synthesis tools (`basecoat_setup_config`, `basecoat_page_architect`, `basecoat_compose_stack`, `basecoat_get_chart_blueprint`, and batch `basecoat_quality_inspector`) use `DEFAULT_STAGE_MAX_BYTES = 24,000` UTF-8 bytes via `toMCPJsonText`; single-file `basecoat_quality_inspector` audits stay bounded to `1,999` UTF-8 bytes.
3. **22 canonical tools in `ListTools`**: Keep `ListTools` to the exact 22 canonical tools with `openWorldHint: false`. Expose backward-compatible aliases in `CallTool` only.
4. **Basecoat 1.5.2 compliance**: Use `class="btn"` with `data-variant` / `data-size` (never pre-1.0 `btn-primary` or `btn-xs`), keep `.card` clean (no `border` or `max-w-prose`), and never add DaisyUI classes or emojis to tracked files.
5. **ASCII-only text hygiene**: Use ASCII `-` instead of em-dashes or en-dashes, and avoid emojis in code, docs, templates, and snapshots.

## Authoring Snapshots and Skills

- **Macro blocks & recipes**: Edit files under `src/macros/authoring/`, then run `npm run compile:blocks` and verify with `npm run compile:blocks:check`.
- **Semantics & FSM recipes**: Edit `src/semantics/fixtures.ts`, then run `npm run compile:semantics` and verify with `npm run compile:semantics:check`.
- **Skills vault**: After editing `skills/`, run `npm run sync:skills && npm run sync:skills:check`.
- **Tests**: Add focused regression tests under `tests/*.test.ts`. Never spawn headless browsers or network requests inside `tests/`.

## Pull Request Checklist

- [ ] `npm run check` passes (typecheck, snapshot checks, catalog integrity, tests, diff whitespace check)
- [ ] `npm run probe` passes all 11 stdio consumer gates
- [ ] `npm pack --dry-run --json --ignore-scripts` reviewed if package contents changed
- [ ] `CHANGELOG.md` updated for user-visible changes
