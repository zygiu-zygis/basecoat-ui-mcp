<p align="center">
  <img src="assets/logo.svg" alt="Basecoat UI MCP" width="64" height="64" />
</p>

<h1 align="center">Basecoat UI MCP</h1>

<p align="center">
  <strong>Offline Model Context Protocol server for Basecoat UI 1.5.2 (shadcn/ui look without bundling or requiring React).</strong><br>
  71 curated components (100% stack and blueprint coverage), 211 SaaS &amp; editorial page blueprints, 84 macro blocks, 62 stacks, 56 SVG/ApexCharts, 22 FSM recipes, 3 MCP prompts, and WCAG/APCA static audit for HTML, Astro, PHP/WordPress, JS, TS, Next.js, and Tailwind CSS 4.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@intellmedia/basecoat-ui-mcp"><img src="https://img.shields.io/npm/v/@intellmedia/basecoat-ui-mcp?style=flat&color=3b82f6&logo=npm&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/@intellmedia/basecoat-ui-mcp"><img src="https://img.shields.io/npm/dm/@intellmedia/basecoat-ui-mcp?style=flat&color=10b981" alt="npm downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-amber?style=flat" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.14-emerald?style=flat&logo=node.js&logoColor=white" alt="Node.js version" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Network-0KB_Offline-09090b?style=flat&logo=shield&logoColor=emerald" alt="Offline Safe" />
</p>

The canonical scoped npm package is `@intellmedia/basecoat-ui-mcp` (MCP Registry ID `io.github.zygiu-zygis/basecoat-ui-mcp`). The server exposes a deterministic, offline registry for AI coding agents instead of requiring clients to scrape documentation. It runs over local stdio with **zero runtime network requests**, bounded JSON responses (**<= 1,999 UTF-8 bytes** for single-component/macro/semantic lookups and single-file `basecoat_quality_inspector`; structure-preserving **<= 24,000 UTF-8 bytes** for Stage 1-4 synthesis tools and batch inspections), strict Did-You-Mean parameter validation, and bounded lexical/heuristic static source validation. The host application remains responsible for rendering, data access, authentication, sessions, credentials, OAuth, captcha, and other runtime behavior.

## Install

Requires Node.js **22.14.0** or newer.

### Quick Start by Client

#### Antigravity (`~/.gemini/antigravity/mcp_config.json`)

```json
{
  "mcpServers": {
    "basecoat-ui": {
      "command": "npx",
      "args": ["-y", "@intellmedia/basecoat-ui-mcp", "--project-root", "/absolute/path/to/your/application"]
    }
  }
}
```

#### Claude Code (CLI)

User-wide registration using the installed local binary (recommended for workstation subagents):

```sh
claude mcp add -s user basecoat-ui -- basecoat-ui-mcp
```

Or per-project with `npx`:

```sh
claude mcp add basecoat-ui -- npx -y @intellmedia/basecoat-ui-mcp --project-root $(pwd)
```

#### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "basecoat-ui": {
      "command": "npx",
      "args": ["-y", "@intellmedia/basecoat-ui-mcp", "--project-root", "/absolute/path/to/your/application"]
    }
  }
}
```

#### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "basecoat-ui": {
      "command": "npx",
      "args": ["-y", "@intellmedia/basecoat-ui-mcp", "--project-root", "${workspaceFolder}"]
    }
  }
}
```

#### Windsurf (`~/.codeium/windsurf/mcp_config.json`)

```json
{
  "mcpServers": {
    "basecoat-ui": {
      "command": "npx",
      "args": ["-y", "@intellmedia/basecoat-ui-mcp", "--project-root", "${workspaceFolder}"]
    }
  }
}
```

### npm (global or direct)

```sh
npm install --global @intellmedia/basecoat-ui-mcp
```

Add the global binary or direct `dist/server/stdio.js` entrypoint with an absolute `--project-root`:

```json
{
  "mcpServers": {
    "basecoat-ui": {
      "command": "basecoat-ui-mcp",
      "args": ["--project-root", "/absolute/path/to/your/application"]
    }
  }
}
```

Published packages include prebuilt `dist/` (with `0o755` executable mode on `dist/server/stdio.js`) and immutable snapshots under `src/semantics/` and `src/macros/`. Server startup reads those snapshots and never writes inside the installed package.

### From source

```sh
git clone https://github.com/zygiu-zygis/basecoat-ui-mcp.git
cd basecoat-ui-mcp
npm ci
npm run build
npm start -- --project-root /absolute/path/to/your/application
```

After rebuilding a local checkout (`npm run build`), reload the MCP server in your editor/client so cached tool lists and instructions refresh. `--project-root` takes precedence over `BASECOAT_PROJECT_ROOT`, which takes precedence over enclosing `.git` / `pnpm-workspace.yaml` / `package.json` auto-inference on `filePath` / `filePaths` calls. The server exposes stdio plus fast one-shot CLI helpers.

### Fast One-Shot CLI Mode (Subagents / Swarm / CI)

```sh
basecoat-ui-mcp --version
basecoat-ui-mcp --inspect apps/web/src [--include-scripts] --style-pack mira [--compact] [--enforce-fsm] [--scope main] [--cms]
basecoat-ui-mcp --project-root /abs/repo --inspect /tmp/DraftA.astro /tmp/DraftB.astro --style-pack mira
basecoat-ui-mcp --call basecoat_component_syntax '{"components":["card","badge"],"size":"sm"}'
```

## Project-root configuration

The configured root controls three local paths:

- `DESIGN.md` is read from that directory by `basecoat://project/context`.
- Persistent macro sessions are stored under `<project-root>/.basecoat/designer/`.
- `.basecoat/rhythm.json` is an optional strict override (regular non-symlink file <= 65,536 UTF-8 bytes inside `.basecoat/`).

Only that exact directory is used. The server does not walk parent directories or follow symlinks, and never writes host application source files.

## Cheap-First 4-Stage Workflow

Follow the Cheap-First 4-Stage Intent Workflow before hand-writing Basecoat markup or grepping `node_modules/basecoat-css`:

1. **Stage 1 - Architect**: Run `basecoat_setup_config` (framework boilerplate, Tailwind 4 OKLCH tokens, 8 style packs `vega..rhea`, no-flash dark mode script) and `basecoat_page_architect` (layout scaffold + slot topology).
2. **Stage 2 - Rules & Rhythm**: Run `basecoat_rules_enforcer` (Tailwind v4, Basecoat 1.5.2 attributes, FSM `data-state`, landmark invariants) and `basecoat_creative_director` (Kanso 4px/8px optical rhythm, density profiles, typography ladder, contrast pairings).
3. **Stage 3 - Syntax, Stacks & Charts**: Run `basecoat_compose_stack` (62 composable stacks across 9 categories into 24 canonical shells), `basecoat_component_syntax` (FSM-bound markup + `skillUri`), and `basecoat_list_charts` / `basecoat_get_chart_blueprint` (56 SVG Bezier & ApexCharts blueprints).
4. **Stage 4 - Quality Audit**: Run `basecoat_quality_inspector` (or `validate_composition` / `validate_markup`) to verify 0-100 score, WCAG 2.1 / APCA contrast, ARIA bindings, unlayered CSS resets, and Basecoat 1.5.2 class compliance.

## Basecoat MCP tools (22 Canonical + Symmetrical Aliases)

`ListTools` exposes **22 canonical offline MCP tools** with `annotations.openWorldHint === false` and strict Poka-Yoke input validation. Unrecognized parameter keys fail closed (`isError: true`) with `Unknown parameter "X" for <tool>. Did you mean "Y"? Valid parameters: ...`, while preserving documented parameter aliases (`id`, `componentId`, `name`, `component`, `chartId`, `shellId`, `code`, `html`, `markup`, `search`, `query`) and empty `{}` catalog summary calls.

### Complete MCP Tool Table

| Canonical Tool | Symmetrical CallTool Alias | Layer | Description | Mode |
| --- | --- | --- | --- | --- |
| `basecoat_setup_config` | `setup_config` | Setup & Config | Generates Tailwind CSS 4 imports, OKLCH tokens, no-flash dark mode, and PHP/WordPress `@tailwindcss/cli` setup | Read-only |
| `basecoat_page_architect` | `get_page_architect` | Intent Fast Path | Plans complete layout scaffolds with container grid contracts and explicit slot topology | Read-only |
| `basecoat_compose_stack` | `compose_stack` | Intent Fast Path | Assembles 62 component stacks into canonical shells (`sidebar-01..16`, `saas-multi-tenant-shell`, `ai-agent-studio-shell`, `saas-settings-billing-shell`, `saas-inbox-triage-shell`, `editorial-portal-shell`, `topbar`, `inset`, `split`) | Read-only |
| `basecoat_rules_enforcer` | `enforce_rules`, `get_design_rules` | Intent Fast Path | Enforces technical constraints across Tailwind v4, FSM contracts, semantic tokens, and dashboard rules | Read-only |
| `basecoat_creative_director` | `get_creative_direction` | Intent Fast Path | Surfaces Kanso minimalism, 4px/8px optical rhythm, density profiles, typography ladders, and contrast pairings | Read-only |
| `basecoat_component_syntax` | `get_component_syntax` | Intent Fast Path | Delivers copy-pasteable HTML/Astro markup with FSM state variants, inline SVG icons, and `skillUri` | Read-only |
| `basecoat_list_charts` | `list_charts` | Charts & Data Viz | Lists and filters 56 theme-aware chart blueprints across 7 categories with keyword search | Read-only |
| `basecoat_get_chart_blueprint` | `get_chart_blueprint` | Charts & Data Viz | Retrieves chart HTML (`--chart-1..5`), layout footprint, and mount scripts for 5 frameworks | Read-only |
| `basecoat_quality_inspector` | `inspect_quality` | Quality & Audit | Audits HTML, Astro, PHP, JS, TS & XML/CMS pages (`scope="main"`, `cms=true`, `scratch/` paths, batch up to 1,000, snippets up to 200) with Score (0-100), grade, 21 traps, and auto-fixes | Read-only |
| `search_components` | `basecoat_search_components` | Components | Searches up to 8 compact summaries by intent and/or query across 71 curated components | Read-only |
| `get_component_details` | `basecoat_get_component_details` | Components | Retrieves minimal template, dependencies, and composition rules (<= 1,999 UTF-8 bytes single lookup; empty `{}` returns the 71-component index, ~12.6 KB) | Read-only |
| `get_component_html` | `basecoat_get_component_html` | Components | Retrieves HTML markup template and dependencies for any curated component | Read-only |
| `validate_composition` | `basecoat_validate_composition` | Static Analysis | Checks up to 256 KiB of HTML/Astro/JS/TS source for migration errors, rhythm, FSM bindings, CSS resets, and WCAG/APCA | Read-only |
| `validate_markup` | `basecoat_validate_markup` | Static Analysis | Validates HTML/Astro/JS/TS markup syntax, structure, landmark ordering, and semantic constraints | Read-only |
| `search_macro_blocks` | `basecoat_search_macro_blocks`, `list_blocks` | Macro Graph | Searches approved macro layout blocks across 84 blocks and aliases | Read-only |
| `get_macro_block` | `basecoat_get_macro_block` | Macro Graph | Retrieves a section of a compiled macro block blueprint (`manifest`, `structure`, `slots`, `ports`, `rules`, etc.) | Read-only |
| `begin_design` | `basecoat_begin_design` | Macro Graph | Creates a persistent design session under `.basecoat/designer/` pinning profile and registry revision | Mutation (idempotent) |
| `get_design_context` | `basecoat_get_design_context` | Macro Graph | Reads focused design session views (`sessions`, `overview`, `decisions`, `graph`, `rules`, `focus`, `next`) | Read-only |
| `apply_design_patch` | `basecoat_apply_design_patch` | Macro Graph | Applies atomic graph mutations with `expectedRevision` and idempotent `operationId` | Mutation (idempotent) |
| `validate_design` | `basecoat_validate_design` | Macro Graph | Validates draft or complete design graphs, returning diagnostic totals and paginated issues | Read-only |
| `get_rhythm_rules` | `basecoat_get_rhythm_rules` | Semantics & Tokens | Reads effective semantic rhythm profiles and approved utilities by family, supporting `.basecoat/rhythm.json` | Read-only |
| `get_fsm_recipe` | `basecoat_get_fsm_recipe` | Semantics & State | Reads FSM states, events, transitions, guards, and actions across 22 recipes | Read-only |

### MCP Prompts (`ListPrompts` / `GetPrompt`)

- `build_page` (`pageType` required, `stylePack` optional, `density` optional) - guides full page assembly via the 4-Stage Workflow.
- `audit_markup` (`markup` required, `densityProfile` optional) - audits existing markup against Basecoat 1.5.2, Tailwind v4, FSM, and WCAG/APCA rules.
- `build_agent_chat` (`features` optional) - composes Basecoat 1.5.2 AI/agent chat and trace interfaces using `message-scroller`, `message`, `bubble`, `trace`, `code-block`, `attachment`, `questionnaire`, and `marker`.

### MCP Resource Templates (5 Templates) & Authoritative Resources

| URI / Template | Kind | Description | MIME Type |
| --- | --- | --- | --- |
| `basecoat://skills/components/{id}` | Resource Template | Dynamic component guide lookup across all 71 Basecoat 1.5.2 components | `text/markdown` |
| `basecoat://skills/files/{path}` | Resource Template | Dynamic file access across the 109 markdown files in the 3-pillar Skill Vault | `text/markdown` |
| `basecoat://skills/{id}` | Resource Template | Pillar lookup (`core`, `dashboard`, `charts`) | `text/markdown` |
| `basecoat://design/{topic}` | Resource Template | Design contract lookup (`rhythm`, `theming`) | `text/markdown` |
| `basecoat://catalog/{name}` | Resource Template | Read-only catalog summaries (`components`, `stacks`, `charts`, `rules`, `pages`, `principles`). Prefer `basecoat_page_architect({ list: true })` (5.2 KB) over raw `basecoat://catalog/pages` (1.72 MiB). | `application/json` |
| `basecoat://skills/core` | Skill Vault | Core Basecoat UI design philosophy, Kanso minimalism, and 71-component reference | `text/markdown` |
| `basecoat://skills/dashboard` | Skill Vault | Enterprise dashboard architecture, layout patterns, page types, and audit checklists | `text/markdown` |
| `basecoat://skills/charts` | Skill Vault | Theme-aware chart blueprints, `--chart-1..5` mapping, and multi-framework mounts | `text/markdown` |
| `basecoat://design/rhythm` | Design System | Content hierarchy, 4px/8px optical spacing rhythm, typography ladders, and density profiles | `text/markdown` |
| `basecoat://design/theming` | Theming & Dark Mode | OKLCH token contract, 8 style packs (`Vega..Rhea`), `html.dark` (`themeMode`), and CSS pitfall guards | `text/markdown` |
| `basecoat://integration/frameworks` | Integration Guide | Astro, Next.js, Express, Vite, Tailwind CSS 4, `deferMutations()`, and `initAll({ force: true })` | `text/markdown` |
| `basecoat://project/context` | Project Context | Live on-demand read of the host project's `DESIGN.md` (<= 6,000 UTF-8 bytes) | `application/json` |

Unknown `basecoat://` URIs return `-32002` with ranked `suggestResourceUris` candidates.

## Basecoat 1.5.2 Catalog & Capabilities

### Authoritative Catalog Counts

- **71 Curated Components**: All 57 `shadcn/ui` new-york-v4 primitives, 5 Basecoat/MCP extensions (`field-group`, `native-select`, `segmented-toggle`, `svg-area-chart`, `theme-switcher`), plus 9 AI/agent chat and layout primitives (`attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, `trace`).
- **211 SaaS & Editorial Page Blueprints**: Accessible via `basecoat_page_architect` (`list: true`, `shellKind`, `saasArchetype`, `pageId`) with container grid contracts, slot topology, and `antiSlopRequirements`.
- **84 Macro Blocks & Aliases**: `sidebar-01..16`, `dashboard-01..07`, `login-01..05`, `signup-01..05`, `otp-01..05`, `mail`, `tasks`, `forms`, `products`, `analytics`, `billing`, `settings`, and workspace/auth partials.
- **11 Page Recipes & 11 Creative Direction Groups**: `workspace-dashboard`, `ecommerce-overview`, `analytics-workspace`, `workspace-settings`, `workspace-detail`, `tasks-table-workspace`, `mail-workspace`, `auth-flow`, `auth-split-flow`, `data-records`, and `marketing-pricing`, paired with 11 Kanso & anti-slop direction groups (`anti-slop`, `composition`, `design-trends`, `icons`, `images`, `motion`, `experience`, `typography`, `whitespace`, `hierarchy`, `style-packs`).
- **62 Composable Component Stacks & 24 Canonical Shells**: Across 9 categories (`shell-stacks`, `header-stacks`, `kpi-stacks`, `chart-stacks`, `table-stacks`, `overlay-stacks`, `form-stacks`, `saas-workspace-stacks`, `ai-agent-stacks`) covering **71/71** Basecoat components with automated slot hydration.
- **56 Theme-Aware Chart Blueprints**: Across 7 categories (`area`, `bar`, `line`, `pie`, `radar`, `radial`, `tooltip`) with SVG Bezier default engine, `var(--chart-1..5)` CSS tokens, `<table class="sr-only">` fallback, and mounts for 5 frameworks (`vanilla`, `astro`, `react`, `vue`, `svelte`).
- **22 Deterministic FSM Recipes**: Covering `dialog`, `alert-dialog`, `drawer`, `sheet`, `navigation`, `collapsible-navigation`, `auth-flow`, `tabs`, `dropdown-menu`, `popover`, `select`, `combobox`, `command`, `toast`, `accordion`, `slider`, `carousel`, `context-menu`, `menubar`, `navigation-menu`, `resizable`, and `input-otp`.
- **109 Markdown Files across the 3-Pillar Skill Vault**: `skills/basecoat`, `skills/basecoat-dashboard`, and `skills/basecoat-charts`.

### Basecoat 1.5.2 Runtime & Markup Contract

- **Buttons, Variants & Style Pack Heights**: Use `class="btn"` with `data-variant="default|secondary|destructive|outline|ghost|link"` and `data-size="xs|sm|default|lg|icon|icon-xs|icon-sm|icon-lg"`. Note Mira heights (`xs=20px`, `sm=24px`, `default=28px`, `lg=32px`; match `h-9` `36px` inputs with explicit `h-9`) vs Vega (`sm=32px`, `default=36px`, `lg=40px`). Legacy pre-1.0 classes such as `btn-primary` or `btn-xs` are rejected.
- **Native Dialogs & Sheets**: `<dialog class="dialog">`, `<dialog class="alert-dialog">`, and `<dialog class="sheet">` (powered by `basecoat-css/drawer`; `sheet` resolves directly to `sheet`, not `drawer`).
- **Controller Lifecycle & Granular CSS**: Import granular CSS/JS modules only (pass `components: [...]` to `basecoat_setup_config` to keep inline Astro CSS `< 85 KB` for Mobile PageSpeed 100; never combine `@import "basecoat-css"` with `@import "basecoat-css/<pack>"` or import `basecoat-css/all`). In Basecoat 1.5.2, `<nav class="tabs">` link navigation (`aria-current="page|true"`) requires no JS, and `resizable` exposes `group.refresh()` while preserving the split on dynamic separator replacement. Use `window.basecoat.deferMutations()` around batched DOM swaps and `window.basecoat.initAll({ force: true })` after hydration or client router swaps.
- **Static Quality Audit & Auto-Discovery**: `basecoat_quality_inspector` audits HTML, `.astro`, `.php`/`.phtml`, `.js`/`.ts` client binders/SSR builders, and XML/CDATA feeds (`--include-scripts`, `--scope main`, `--cms` in CLI); supports sanctioned Antigravity `brain/*/scratch/` `filePaths`, `scope: "main"`, `cms: true`, `allowedOrigins` + auto `canonical`/`og:url`/`base` same-origin asset detection, and zero-JS `<details name>` / `--slider-value` patterns; auto-discovers project CSS (including `theme/`, `themes/`, `assets/`), `<style>` blocks across `layouts/`/`components/`/`pages/`, DOM hooks, exported `src/{lib,scripts,components}` class constants, and Astro frontmatter ternaries; allows `-m*-px` 1px hairline overlap; and catches 21 layout/theme/a11y/modern-web traps (`.btn` SVG missing `data-icon`, raw `:invalid` CSS, IME-unsafe `Enter` submit, nested `<form>`, heading in `<summary>`, redundant `<dialog role="dialog" aria-modal>`, `.card` + `max-w-prose`, `.fieldset` + `items-center`, `.field > [role="group"].flex-wrap`, `--secondary == --card`, monolithic CSS, `select` `-webkit-appearance: none`, inline height mismatches, grid `<li>` `min-w-0`, nested `<a>`/`<button>`, `hidden` flex/grid conflict, `<select onchange="...submit()">`, empty stretched `<a>`, wrapped `.touch-target-44` overhang, `role="listbox"` missing `role="option"`, and `<label title="...">` hints).
- **CSS & Templates**: Supports `basecoat-css/typeset`, warns on `legacy-compat-class` and `surface-double-framing`, and documents `node_modules/basecoat-css/templates/{nunjucks,jinja}` (replacing deprecated `basecoat-cli`).

## Minimal HTML example

The host application supplies its compiled Tailwind CSS 4 and Basecoat stylesheet:

```html
<link rel="stylesheet" href="/assets/basecoat.css">
<button type="button" class="btn" data-variant="default">Save changes</button>
```

### Header Control Cluster (Style Preset Selector + Theme Switcher)

```html
<div class="flex items-center gap-2">
  <select id="style-variant-select" class="select h-8 w-28 text-sm leading-none" aria-label="Style pack">
    <option value="vega">Vega</option>
    <option value="nova">Nova</option>
    <option value="maia">Maia</option>
    <option value="lyra">Lyra</option>
    <option value="mira">Mira</option>
    <option value="luma">Luma</option>
    <option value="sera">Sera</option>
    <option value="rhea">Rhea</option>
  </select>
  <button type="button" aria-label="Toggle dark mode" data-tooltip="Toggle dark mode" data-side="bottom" onclick="window.basecoat.theme.toggle()" class="btn size-8" data-variant="outline" data-size="icon">
    <span class="hidden dark:block" aria-hidden="true"><svg class="lucide lucide-sun size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m-7.07-2.93 1.41-1.41m11.32-11.32 1.41-1.41M2 12h2m16 0h2m-2.93 7.07-1.41-1.41M6.34 6.34 4.93 4.93"/></svg></span>
    <span class="block dark:hidden" aria-hidden="true"><svg class="lucide lucide-moon size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg></span>
  </button>
</div>
```

## Plugin & Rule Integration

- **Claude Code Plugin**: `.claude-plugin/plugin.json` wires `.claude/rules/basecoat.md`, `templates/cursor/basecoat-designer.mdc`, and all 3 Skill Vault pillars (`skills/basecoat/SKILL.md`, `skills/basecoat-dashboard/SKILL.md`, `skills/basecoat-charts/SKILL.md`).
- **Cursor Plugin**: `.cursor-plugin/plugin.json` wires `templates/cursor/basecoat-designer.mdc` and all 3 Skill Vault pillars.
- Copy `templates/cursor/basecoat-designer.mdc` into a host project's `.cursor/rules/` or `.claude/rules/basecoat.md` into `.claude/rules/` for automatic 4-Stage Workflow enforcement.

## Development and verification

Install dependencies with `npm ci`, then run the full local check:

```sh
npm run check
npm pack --dry-run --json --ignore-scripts
npm run release:audit
node --import tsx scripts/release-check.ts --phase=pre-release
mcp-publisher validate
```

`npm run check` runs `typecheck`, `compile:semantics:check`, `compile:blocks:check`, `test:integrity` (`scripts/verify-catalog-counts.mjs`), `npm test` (including `tests/no-network.test.ts` and `tests/package-contract.test.ts`), and `git diff --check origin/main`.

Maintainer operational procedures live in [docs/RUNBOOK-OPS.md](docs/RUNBOOK-OPS.md) and [docs/runbooks/release-process.md](docs/runbooks/release-process.md). See [ARCHITECTURE.md](ARCHITECTURE.md) for runtime boundaries, persistence, packet limits, and sync policy. Report reproducible defects in the [issue tracker](https://github.com/zygiu-zygis/basecoat-ui-mcp/issues).

## License and upstream attribution

Released under the [MIT License](LICENSE).

Basecoat UI is an independent MIT-licensed project by Ronan Berder. Adapted templates and metadata retain the complete Basecoat notice in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Basecoat adapts design patterns from [shadcn/ui](https://ui.shadcn.com); the notice preserves that attribution. No Basecoat CSS or shadcn source is vendored here.

## Author

Created and maintained by [Žygimantas Jasiulionis](https://zygimantas.jasiulionis.eu/) / Intellmedia. See the [Basecoat UI MCP project page](https://zygimantas.jasiulionis.eu/en/work/basecoat-ui-mcp/) for overview and documentation.
