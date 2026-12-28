# Architecture

Author and maintainer: **Žygimantas Jasiulionis / Intellmedia**.

## Runtime boundaries

```text
MCP client --stdio--> dist/server/stdio.js -> dist/server/index.js
                                                |- prompts -> build_page, audit_markup, build_agent_chat
                                                |- templates -> 5 ResourceTemplates + suggestResourceUris
                                                |- tools/tool-input.js + suggest.js -> strict Did-You-Mean validation
                                                |- tools/setup-config.js -> boilerplate + 8 style packs
                                                |- tools/page-architect.js -> recipe + macro scaffolds
                                                |- tools/compose-stack.js -> 62 stacks + 24 canonical shells
                                                |- tools/rules-enforcer.js -> TW4 / FSM / a11y rules
                                                |- tools/creative-director.js -> Kanso rhythm / density
                                                |- tools/component-syntax.js -> FSM states + skillUri + SVG icons
                                                |- tools/charts.js -> 56 SVG Bezier & ApexCharts blueprints
                                                |- tools/quality-inspector.js -> HTML/Astro/JS/TS/XML audit + auto-fix
                                                |- tools/search.js -> registry.index (71 components)
                                                |- tools/details.js -> registry.details[id] (<= 1,999 B single; {} = 71-item index)
                                                |- tools/validate.js -> HTML/script lexer + TW4/a11y/compat checks
                                                |- macros/* -> design sessions + 84 block blueprints + 11 recipes
                                                |- semantics/* -> rhythm profiles + 22 FSM recipes
                                                `- resources -> 3-pillar Skill Vault (109 files) + design

Maintainer only: scripts/sync.ts --HTTPS--> Basecoat GitHub (explicit commit SHA)
                              `- validate -> atomic components.json replacement
Maintainer only: scripts/compile-blocks.ts -> src/macros/registry.snapshot.json
Maintainer only: scripts/compile-semantics.ts -> src/semantics/semantics.snapshot.json
Maintainer only: scripts/import-blocks.ts --local files--> src/macros/authoring/blocks
```

The build compiles `src/` into the ignored `dist/` directory and sets executable permissions (`0o755`) on `dist/server/stdio.js`. The server never imports the sync entry and has no HTTP client, remote documentation dependency, frontend framework runtime, vector store, or cache service (`tests/no-network.test.ts` enforces zero network imports or calls under `src/`). Production dependencies are `@modelcontextprotocol/sdk` (`1.32.3`) and `zod` (`4.6.7`); TypeScript (`5.9.3`) and tsx are development-only.

The package-facing commands are:

- `npm run build` - compile `src/` to `dist/` and `chmod 0o755 dist/server/stdio.js`.
- `npm run check` - type-check, verify both compiled snapshots, verify catalog/skill/FSM counts (`test:integrity`), build and test, then check the complete working tree against `origin/main` for whitespace errors.
- `npm run start` - run the compiled stdio server.
- `npm run typecheck` - type-check with `tsconfig.check.json`.
- `npm run test` - build, then run `tests/*.test.ts` with Node's test runner.
- `npm run test:integrity` - run `scripts/verify-catalog-counts.mjs` against all offline catalogs, snapshots, and the Skill Vault.
- `npm run compile:semantics` and `npm run compile:semantics:check` - write or verify the compiled semantic snapshot.
- `npm run compile:blocks` and `npm run compile:blocks:check` - write or verify the compiled macro snapshot.
- `npm run import:blocks` - import local authoring inputs.
- `npm run release:check` - generate local-only release parity evidence across `package.json`, `package-lock.json`, `server.json`, `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, and `src/server/index.ts`.
- `npm run sync` - maintainer-only pinned upstream refresh.

## Protocol Surface: 22 Canonical Tools, Aliases, Prompts & Templates

`ListTools` exposes **22 canonical offline MCP tools** with `annotations.openWorldHint === false` and strict Poka-Yoke schema validation (`Unknown parameter "X" for <tool>. Did you mean "Y"?`). `CallTool` also dispatches symmetrical aliases (`setup_config`, `get_page_architect`, `enforce_rules`, `get_creative_direction`, `compose_stack`, `get_component_syntax`, `list_charts`, `get_chart_blueprint`, `inspect_quality`, `get_design_rules`, `list_blocks`, plus `basecoat_*` prefixes for unprefixed canonical tools) without inflating `ListTools`.

### Complete MCP Tool Table

| Tool Name | Category | Description | Mode |
| --- | --- | --- | --- |
| `basecoat_setup_config` | Setup & Config | Generates Tailwind CSS 4 imports, OKLCH tokens, no-flash dark mode, and PHP/WordPress `@tailwindcss/cli` setup | Read-only |
| `basecoat_page_architect` | Intent Fast Path | Plans complete layout scaffolds with container grid contracts and explicit slot topology | Read-only |
| `basecoat_compose_stack` | Intent Fast Path | Assembles composable component stacks into canonical shells (sidebar-01..16, topbar, inset, split) with slot hydration | Read-only |
| `basecoat_rules_enforcer` | Intent Fast Path | Enforces technical constraints across Tailwind v4, FSM state contracts, semantic tokens, and dashboard rules | Read-only |
| `basecoat_creative_director` | Intent Fast Path | Surfaces Kanso minimalism, 4px/8px optical rhythm, density profiles, typography ladders, and contrast pairings | Read-only |
| `basecoat_component_syntax` | Intent Fast Path | Delivers copy-pasteable HTML/Astro component markup with FSM state variants, inline SVG icons, and `skillUri` | Read-only |
| `basecoat_list_charts` | Charts & Data Viz | Lists and filters 56 theme-aware chart blueprints across 7 categories with keyword search | Read-only |
| `basecoat_get_chart_blueprint` | Charts & Data Viz | Retrieves chart HTML using semantic CSS tokens (`--chart-1..5`) and mount scripts for 5 frameworks | Read-only |
| `basecoat_quality_inspector` | Quality & Audit | Audits HTML/Astro/PHP/JS/TS and live CMS pages (`scope="main"`, `cms=true`, `scratch/` paths) with Score (0-100), letter grade, 21 traps, syntax violations, a11y omissions, and auto-fix suggestions | Read-only |
| `search_components` | Components | Searches up to 8 compact component summaries by intent and/or query across 71 curated components | Read-only |
| `get_component_details` | Components | Retrieves minimal component template, dependencies, and composition guidance (<= 1,999 UTF-8 bytes single lookup; empty `{}` returns the 71-component index, ~12.6 KB) | Read-only |
| `get_component_html` | Components | Retrieves HTML markup template and dependencies for any curated component | Read-only |
| `validate_composition` | Static Analysis | Statically checks up to 256 KiB of markup for migration errors, rhythm, FSM bindings, and accessibility | Read-only |
| `validate_markup` | Static Analysis | Validates HTML/Astro markup syntax, structure, landmark ordering, and semantic constraints | Read-only |
| `search_macro_blocks` | Macro Graph | Searches approved macro layout blocks by query, role, family, or tag across 84 blocks and aliases | Read-only |
| `get_macro_block` | Macro Graph | Retrieves a section of a compiled macro block blueprint (manifest, structure, slots, ports, rules, etc.) | Read-only |
| `begin_design` | Macro Graph | Creates a persistent, hash-verified design session under `.basecoat/designer/` pinning profile and registry revision | Mutation (idempotent) |
| `get_design_context` | Macro Graph | Reads focused design session views (`sessions`, `overview`, `decisions`, `graph`, `rules`, `focus`, `next`) | Read-only |
| `apply_design_patch` | Macro Graph | Applies atomic graph mutations with `expectedRevision` and idempotent `operationId` | Mutation (idempotent) |
| `validate_design` | Macro Graph | Validates draft or complete design graphs, returning diagnostic totals and paginated issues | Read-only |
| `get_rhythm_rules` | Semantics & Tokens | Reads effective semantic rhythm profiles and approved utilities by family, supporting project-local overrides | Read-only |
| `get_fsm_recipe` | Semantics & State | Reads finite state machine interaction states, events, transitions, guards, and actions across 22 recipes | Read-only |

### MCP Prompts (3 Prompts)

| Prompt Name | Arguments | Purpose |
| --- | --- | --- |
| `build_page` | `pageType` (required), `stylePack` (optional), `density` (optional) | Guides an agent through the 4-Stage Intent Workflow to assemble a complete page |
| `audit_markup` | `markup` (required), `densityProfile` (optional) | Guides an agent to audit and repair HTML/Astro markup against Basecoat 1.5.2, Tailwind v4, FSM, and WCAG/APCA rules |
| `build_agent_chat` | `features` (optional) | Composes Basecoat 1.5.2 AI/agent chat and trace interfaces (`message-scroller`, `message`, `bubble`, `trace`, `code-block`, `attachment`, `questionnaire`, `marker`) |

### MCP Resource Templates (5 Templates) & Core Resources

| Resource / Template URI | Category | Description | MIME Type |
| --- | --- | --- | --- |
| `basecoat://skills/components/{id}` | Skill Template | Dynamic component guide lookup across all 71 Basecoat 1.5.2 components | `text/markdown` |
| `basecoat://skills/files/{path}` | Skill Template | Dynamic lookup across the 109 markdown files in the 3-pillar Skill Vault | `text/markdown` |
| `basecoat://skills/{id}` | Skill Template | Top-level pillar lookup (`core`, `dashboard`, `charts`) | `text/markdown` |
| `basecoat://design/{topic}` | Design Template | Design contract lookup (`rhythm`, `theming`) | `text/markdown` |
| `basecoat://catalog/{name}` | Catalog Template | Read-only catalog summaries (`components`, `stacks`, `charts`, `rules`, `pages`, `principles`). Prefer `basecoat_page_architect({ list: true })` (5.2 KB) over reading raw `basecoat://catalog/pages` (1.72 MiB). | `application/json` |
| `basecoat://skills/core` | Skill Vault | Core Basecoat UI design philosophy, Kanso minimalism, and 71-component reference | `text/markdown` |
| `basecoat://skills/dashboard` | Skill Vault | Dashboard architecture, layout patterns, page types, sidebar configurations, and audit checklists | `text/markdown` |
| `basecoat://skills/charts` | Skill Vault | Theme-aware chart blueprints, CSS token mapping (`--chart-1..5`), and multi-framework integration | `text/markdown` |
| `basecoat://design/rhythm` | Design System | Content hierarchy, 4px/8px optical spacing rhythm, typography ladders, and density profiles | `text/markdown` |
| `basecoat://design/theming` | Theming & Dark Mode | Basecoat 1.5.2 OKLCH token contract, 8 style packs (`Vega..Rhea`), `html.dark` (`themeMode`), and CSS pitfall rules | `text/markdown` |
| `basecoat://integration/frameworks` | Integration Guide | Production integration guide covering Astro, Next.js, Express, Vite, Tailwind CSS 4, `deferMutations()`, and `initAll({ force: true })` | `text/markdown` |
| `basecoat://project/context` | Project Context | Live on-demand read of the host project's `DESIGN.md` (bounded to 6,000 UTF-8 bytes) | `application/json` |

Unknown `basecoat://` URIs return `-32002` with ranked `suggestResourceUris` candidates.

Macro layout contracts are project-specific blueprints compiled into
`src/macros/registry.snapshot.json`. They are not features supplied by shadcn or
by MCP itself. Design sessions persist under
`<projectRoot>/.basecoat/designer/` with a content-addressed registry revision
(`r:<hash>`) and immutable design snapshots (`d:<designId>@<revision>`).

## Semantic boundaries and compilation

The semantic registry provides compiled rhythm profiles and 22 FSM recipes from `src/semantics/semantics.snapshot.json`. Runtime startup reads this packaged snapshot from the source package layout, including when execution begins in `dist/`. It never creates or rewrites package files. Only the explicit `compile:semantics` authoring command writes the snapshot.

Rhythm profiles keep a semantic ID separate from its approved Tailwind utility. The ID is design metadata; the utility is executable class text. FSM recipes define states, events, transitions, guards, and metadata-only actions. They are not runtime implementations. The packaged semantic snapshot covers Basecoat 1.5.2 interactive controllers including `dialog`, `alert-dialog`, `drawer`, `sheet`, `navigation` (alias `collapsible-navigation`), `auth-flow`, `tabs`, `dropdown-menu`, `popover`, `select`, `combobox`, `command`, `toast`, `accordion`, `slider`, `carousel`, `context-menu`, `menubar`, `navigation-menu`, `resizable`, and `input-otp`.

Both semantic tools use content-addressed refs, bounded pagination, and immutable snapshots like macro tools. The loader verifies every record key against its canonical content hash, checks alias targets and identities, then verifies the registry revision. Project-local rhythm overrides at `<projectRoot>/.basecoat/rhythm.json` produce an effective profile ref and revision without mutating the packaged snapshot. Overrides are limited to 65,536 UTF-8 bytes. The loader refuses a symlinked `.basecoat` directory, a symlinked or non-regular override file, paths that resolve outside the project root, and oversized or schema-invalid content. Matching override IDs replace base mappings in place and keep the packaged mapping order. Missing or rejected overrides leave the packaged profile unchanged. Changed valid overrides invalidate prior cursors.

## Package boundary

Git omits generated `dist/`. Published npm tarballs include prebuilt `dist/`
because `prepack` runs `npm run build`, the `basecoat-ui-mcp` bin points at
`dist/server/stdio.js` (`0o755`), and `exports` exposes `"."` (`./dist/server/index.js`) and `"./package.json"`. The `files` allowlist ships `dist`, `src/data/catalog`, `src/registry/components.json`, `src/macros/registry.snapshot.json`, `src/semantics/semantics.snapshot.json`, `skills`, `assets/logo.svg`, `templates`, `.claude/rules/basecoat.md`, `.cursor-plugin`, `.claude-plugin`, documentation, and `server.json`. Cloned checkouts must run `npm run build` before `npm start`.

The package contract test runs after the suite build, creates and extracts an
actual npm tarball, copies the already-installed production dependency closure,
marks the extracted package tree read-only, and starts the extracted
`dist/server/stdio.js` with a network tripwire. It completes MCP initialize,
lists all 22 canonical tools and resource URIs, and exercises
`get_rhythm_rules`, `get_fsm_recipe`, `begin_design`, and `validate_composition`
before asserting that designer writes land only under the configured project
root.

## Registry vs tools vs design resources

`src/registry/components.json` is one versioned document validated by `src/registry/schema.ts`:

| Section | Role | Exposed how |
| --- | --- | --- |
| `index` | Search metadata: `id`, `name`, `intent`, `categories`, `keywords` | `search_components` only |
| `details` | Dependencies, minimal markup, composition rules, optional native script | `get_component_details` / `get_component_html` |
| `upstream` | Repository, pinned version, git revision, discovered inventory, CSS classes, source hashes | Maintenance and validator class lists; not returned by search |

Design resources are separate static or host-bound content:

- `basecoat://design/rhythm` - bundled composition guidance (`src/design/rhythm.ts`).
- `basecoat://design/theming` - token contract and single-resolver dark mode (`src/design/theming.ts`).
- `basecoat://integration/frameworks` - bundled production guide (`src/design/integration.ts`).
- `basecoat://project/context` - live read of host `DESIGN.md` (`src/design/project.ts`).

Search never returns markup. Details never participate in search scoring. Resources are opt-in reads, not attached to every tool response.

## Curated templates vs discovered inventory

The registry ships **71 curated components** aligned with Basecoat 1.5.2: all 57 `shadcn/ui` New York v4 primitives adapted for pure Basecoat CSS without React, Basecoat extensions (`field-group`, `native-select`, `segmented-toggle`, `svg-area-chart`, `theme-switcher`), and all 9 AI/agent chat and layout primitives (`attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, `trace`).

### Authoritative Catalog Counts

- **71 Curated Components**: 57 `shadcn/ui` new-york-v4 primitives, 5 Basecoat/MCP extensions, and 9 AI/agent chat/trace primitives with verified HTML/Astro markup templates, zero React bundling requirements, and FSM contracts.
- **211 SaaS & Editorial Page Blueprints**: Page scaffolds across container grid contracts, slot topology, and `antiSlopRequirements`.
- **84 Macro Blocks & Aliases**: Layout blueprints covering `sidebar-01..16`, `dashboard-01..07`, `login-01..05`, `signup-01..05`, `otp-01..05`, `mail`, `tasks`, `forms`, `products`, `analytics`, `billing`, and `settings`.
- **11 Page Recipes**: End-to-end multi-page layout graphs (`workspace-dashboard`, `ecommerce-overview`, `analytics-workspace`, `workspace-settings`, `workspace-detail`, `tasks-table-workspace`, `mail-workspace`, `auth-flow`, `auth-split-flow`, `data-records`, `marketing-pricing`).
- **62 Composable Component Stacks & 24 Canonical Shells**: Composable stacks across 9 categories (`shell-stacks`, `header-stacks`, `kpi-stacks`, `chart-stacks`, `table-stacks`, `overlay-stacks`, `form-stacks`, `saas-workspace-stacks`, `ai-agent-stacks`) covering 71/71 Basecoat components with slot hydration.
- **56 Theme-Aware Chart Blueprints**: Visualizations across 7 categories (`area`, `bar`, `line`, `pie`, `radar`, `radial`, `tooltip`) mapped to CSS tokens (`var(--chart-1)` through `var(--chart-5)`) with mounts for 5 frameworks (`vanilla`, `astro`, `react`, `vue`, `svelte`).
- **22 FSM Recipes**: Deterministic state machines covering Basecoat 1.5.2 interactive controllers (`dialog`, `alert-dialog`, `drawer`, `sheet`, `navigation`, `collapsible-navigation`, `auth-flow`, `tabs`, `dropdown-menu`, `popover`, `select`, `combobox`, `command`, `toast`, `accordion`, `slider`, `carousel`, `context-menu`, `menubar`, `navigation-menu`, `resizable`, `input-otp`).
- **109 Markdown Files across the 3-Pillar Skill Vault**: Distributed across `skills/basecoat` (core foundations and component guides), `skills/basecoat-dashboard` (dashboard architecture, block patterns, and audit checklist), and `skills/basecoat-charts` (ApexCharts blueprints and token mapping).

New upstream components are not auto-promoted into `index` or `details`. Sync updates `upstream.components`, variants, classes, and hashes while preserving curated templates. Promotion requires:

- metadata and keywords for search,
- a complete minimal template under the byte budget,
- verified CSS/JS exports and root classes,
- tests and maintainer review.

This keeps tool output deterministic and bounded. Upstream demo pages are reference material, not drop-in MCP responses.

## Response byte caps

| Surface | Cap | On exceed |
| --- | --- | --- |
| `get_component_details` / `get_component_html` JSON (single-component lookup) | 1,999 UTF-8 bytes | Tool error; no truncation (empty `{}` returns the 71-component index, ~12.6 KB) |
| `basecoat_quality_inspector` (single-file / single-snippet audit) | 1,999 UTF-8 bytes | Deduplicates violations with counts; omits redundant alias arrays when tight |
| Macro tool results (full `CallToolResult`, including `isError`) | 1,999 UTF-8 bytes | Domain error (`PACKET_TOO_LARGE` / pagination) for reads; committed mutations acknowledge with optional `truncated: true` instead of hiding the commit |
| Semantic tool results (`get_rhythm_rules`, `get_fsm_recipe`) | 1,999 UTF-8 bytes | Domain error (`PACKET_TOO_LARGE` / pagination); no truncation |
| Stage 1-4 synthesis tools (`basecoat_setup_config`, `basecoat_page_architect`, `basecoat_compose_stack`, `basecoat_get_chart_blueprint`, batch `basecoat_quality_inspector`) | `DEFAULT_STAGE_MAX_BYTES = 24,000` UTF-8 bytes | Structure-preserving compaction via `toMCPJsonText` (no sliced mid-JSON); `basecoat_compose_stack` never cuts markup: it drops the stack list, then indentation, then returns an error; `basecoat_get_chart_blueprint` sends the mount code once when a reply is too large |
| `search_components` | 8 summaries, schema-bounded fields | N/A |
| `validate_composition` / `validate_markup` input | 256 KiB (262,144 UTF-8 bytes) | Error issue |
| `validate_composition` / `validate_markup` output | 24 issues max | `truncated: true`, `errorsOmitted` when capped errors were dropped |
| `DESIGN.md` read | 6,000 UTF-8 bytes emitted | Truncate on last newline or `. ` boundary inside cap |

`assertDetailBudget` runs at server startup, on each detail request, during sync, and in tests. Macro tools use `boundedMacroResult` / `pageRecords` and measure the final serialized `CallToolResult`. Stage 1-4 synthesis tools use `DEFAULT_STAGE_MAX_BYTES` (`24,000` bytes) with structure-preserving JSON compaction (`toMCPJsonText`), so valid JSON is always returned without slicing mid-string.

Macro packets are deterministic JSON envelopes. Search, block sections,
context views, and validation diagnostics page with opaque cursors tied to the
current query and registry or design snapshot. A changed snapshot makes an old
cursor stale instead of returning an ambiguous continuation.

## Macro composition tools

Macro tools operate on the compiled block and recipe registry and on
project-scoped filesystem sessions:

1. `search_macro_blocks` finds blocks by query, role, family, tag, or compatible
   slot context.
2. `get_macro_block` pages a block's manifest, structure, slots, ports, rules,
   dependencies, or provenance.
3. `begin_design` creates a session and pins the selected profile and registry.
   Pinned registries are hash-verified on load.
4. `get_design_context` reads `sessions`, `overview`, `decisions`, `graph`,
   `rules`, `focus`, or `next`.
5. `apply_design_patch` applies atomic graph operations using
   `expectedRevision` and an idempotent `operationId`. After a successful
   commit, the tool always returns a success acknowledgement; oversized
   optional fields such as validation reports may be omitted with
   `truncated: true`.
6. `validate_design` validates a draft or complete graph and pages diagnostics.

Consumer rule templates: `templates/cursor/basecoat-designer.mdc` and `.claude/rules/basecoat.md`. The server never writes consumer app sources.

## Host project context

Project root comes from `--project-root`, then `BASECOAT_PROJECT_ROOT`, then the launch directory (or enclosing `.git`/`pnpm-workspace.yaml`/`package.json` root for explicit `filePath`/`filePaths` audits when `projectRoot` is omitted). `DESIGN.md`, `.basecoat/rhythm.json`, and explicit `filePath`/`filePaths` audit reads (`<= 256 KiB` for `validate_composition`, `<= 512 KiB` for `basecoat_quality_inspector`) enforce `realpath` containment inside `effectiveRoot` (plus workspace-root `ceilingAbs` fallback and sanctioned scratch directories: Antigravity `brain/*/scratch/` and `ANTIGRAVITY_SCRATCH_DIR`), refuse symlinks (`O_NOFOLLOW`), and check file size before reading. Each `DESIGN.md` resource request re-reads the file so edits are visible immediately, and content is labeled untrusted design data.

The server writes only its own `.basecoat/designer/` store. Immutable publication
fsyncs the temporary file and directory before linking the final name, then
fsyncs the directory after the link. Unsupported directory fsync behavior is
handled only on affected platforms. A rare post-link sync failure leaves the
already committed mutation visible and increments an inspectable process-local
durability-failure counter instead of reporting a false failed mutation.

The server does not write
Astro, HTML, CSS, JavaScript, package, route, auth, or infrastructure files.
The host application owns rendering, data fetching, session and credential
handling, OAuth, captcha, and all other runtime integration.

## Source adaptation and sync policy

The shadcn adaptation path is local-only and authoring-only:

```text
local registry-item.json + reviewed mapping + dependency-lock.json
                         |
                         v
             scripts/import-blocks.ts
                         |
                         v
       curated Basecoat macro authoring block
```

The importer rejects URL-shaped source paths, never fetches a live shadcn registry,
never installs or executes upstream code, and records source hashes plus
`sourceKind: local-shadcn-registry-item` for adapted blocks. The mapping must declare
the boundary `shadcn-registry-item -> basecoat-macro` with `layout: curated`.
Unknown, unlocked, and unsupported dependencies, omitted OAuth/captcha features,
and host application integration requirements are emitted as diagnostics. They
are not silently converted into Basecoat components.

Layout contracts in `slots`, `ports`, `rules`, `layout`, and recipes are this
project's curated macro layer. They are not supplied by shadcn or by MCP.

`scripts/ingest-shadcn-blocks.mjs` has no npm script, but it fetches `ui.shadcn.com`.
It is an old, broken generator of macro authoring blocks; do not run it.

`npm run sync -- --ref <40-character-commit-sha>` is the only supported network boundary.
The command requires an explicit immutable commit SHA; it never resolves a moving
`latest` source:

1. Fetch the Git tree for the supplied commit SHA.
2. Read only files under that pinned tree and validate their content.

`buildSnapshot` then:

- refuses truncated Git trees and empty doc/CSS paths,
- refuses major version bumps without explicit maintainer review,
- **refuses downgrades** when incoming semver is lower than the pinned registry version,
- verifies curated component exports and root CSS classes still exist,
- validates every curated detail for both `astro` and `html` against the byte budget,
- compares upstream `LICENSE.md` to `THIRD_PARTY_NOTICES.md`,
- writes via same-directory atomic rename.

## Validation scope

`validate_composition` and `validate_markup` use a bounded HTML/Astro lexer, not an Astro AST. They return bounded parser diagnostics with line and column, check page-level landmark ordering without treating nested component headers or footers as page landmarks, detect unlayered CSS resets, `legacy-compat-class` usage, `surface-double-framing`, dark-mode native `<select>` issues, WCAG 2.1 / APCA contrast pairings, and distinguish color utilities from text alignment, border style or width, and background layout utilities. They do not execute scripts, inspect runtime interaction, resolve app modules, render, or certify browser runtime accessibility.

## Development guidelines

Do not use emoji in tracked project files, including code, documentation, tests,
logs, templates, generated snapshots, and comments. Use ASCII `-` instead of em-dash.

## Verification

Recommended local checks:

```sh
npm run check
npm pack --dry-run
npm audit --omit=dev
```

`npm audit --omit=dev` is the only listed verification command that needs the
npm advisory service. It is not part of server runtime.

Upstream Basecoat code and adapted examples remain MIT by Ronan Berder. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
