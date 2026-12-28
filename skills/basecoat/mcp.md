# Basecoat UI MCP Tools, Prompts & Resources Reference

The `basecoat-ui-mcp` server provides 22 canonical deterministic tools, 3 MCP prompts, and 5 resource templates (plus static resources) to scaffold, enforce, design, audit, and validate Basecoat 1.5.2 interfaces completely offline.

## The 4-Stage Intent Workflow Tools

1. **`basecoat_page_architect`** (alias: `get_page_architect`)
   - **Intent**: Scaffolds complete page layouts across 211 ported page blueprints (`editorial`, `marketing`, `auth`, `workspace`) plus workflow recipes and macro blocks.
   - **Input**: `pageId`, `list` (auto-enabled when `shellKind` or `saasArchetype` is passed alone), `shellKind`, `saasArchetype`, `limit`, `offset`, `intent`, `query`, `recipe`, `block`, `density`. Shell/stack IDs belong to `basecoat_compose_stack`.
   - **Output**: Semantic Basecoat HTML container scaffolds, grid declarations, slot topology, and distilled `antiSlopRequirements`.

2. **`basecoat_rules_enforcer`** (aliases: `enforce_rules`, `get_design_rules`)
   - **Intent**: Retrieves technical rules covering Tailwind CSS v4, FSM state contracts, semantic tokens, and HTML landmarks.
   - **Input**: `category` (`all`, `tailwind-v4`, `fsm-contracts`, `tokens`, `semantic-html`, `dashboard-patterns`), `code`, `html`.
   - **Output**: Technical rule statements, forbidden syntax, and required idioms.

3. **`basecoat_creative_director`** (alias: `get_creative_direction`)
   - **Intent**: Surfaces visual design intelligence across 11 creative groups: typography ladders, optical spacing rhythm, anti-slop originality evidence, composition, icons, images, motion, Swiss-minimalist trends, and style packs (`vega`, `nova`, `maia`, `lyra`, `mira`, `luma`, `sera`, `rhea`).
   - **Input**: `topic` (`typography`, `whitespace`, `hierarchy`, `elevation`, `style-packs`, `content-strategy`, `density`, `anti-slop`, `composition`, `icons`, `images`, `motion`, `experience`, `design-trends`, `all` + aliases), `trend`, `intent`, `visitorJob`, `stylePack`, `density`.
   - **Output**: Prescriptive design constraints, anti-slop rules, token maps, and layout ratios. `topic: "all"` is a digest of typography, whitespace, hierarchy, elevation, and the style pack: request every other topic (`anti-slop`, `composition`, `motion`, ...) by name.

4. **`basecoat_component_syntax`** (alias: `get_component_syntax`)
   - **Intent**: Provides copy-pasteable component markup across all 71 components with pre-configured FSM state variants (`default`, `active`, `loading`, `disabled`, `open`, `closed`, `invalid`).
   - **Input**: `component` (or `id`/`componentId`/`name`) for single-item output (<= 1999 UTF-8 bytes), or `components: [...]` for bounded batch retrieval (up to 24 KB with `remainingIds`), plus `state`, `variant`, `size` (`xs`, `sm`, `default`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`), `orientation`, `icon`, `environment` (`html`, `astro`, `react`, `vue`, `svelte`).
   - **Output**: Validated Basecoat markup (all 71/71 components self-audit `100/100` under Mira, including authentic `.hover-card > [data-popover]` and `.calendar`), granular CSS/JS controller dependencies (`basecoat-css/components/<comp>.css` plus automatic `popover.css`/`dialog.css` co-dependencies), `sizeHeights` on `button` (Mira `20/24/28/32px`, `form-bar:h-9=36px` vs Vega `32/36/40px`), and `skillUri` (`basecoat://skills/components/<id>`).

5. **`basecoat_compose_stack`** (alias: `compose_stack`)
   - **Intent**: Hydrates 24 canonical shells (`sidebar-01..16`, `saas-multi-tenant-shell`, `ai-agent-studio-shell`, `saas-settings-billing-shell`, `saas-inbox-triage-shell`, `editorial-portal-shell`, `topbar-shell`, `inset-shell`, `split-shell`) and 62 stacks across 9 categories covering all 71/71 Basecoat components (`list: true`, `includeController: true`, accepts `shellId` or singular `stack` alias and automatically promotes `shell-stacks` IDs to `shellId`).

6. **`basecoat_list_charts`** / **`basecoat_get_chart_blueprint`** (aliases: `list_charts`, `get_chart_blueprint`)
   - **Intent**: Discovers and retrieves ApexCharts / SVG chart blueprints mapped to `--chart-1..5`.

7. **`basecoat_setup_config`** (alias: `setup_config`)
   - **Intent**: Generates single-pack Tailwind v4 + Basecoat CSS setup (`@import "basecoat-css/<pack>";` - never combined with `@import "basecoat-css";`), `php`/`wordpress` static `@tailwindcss/cli` + `@source` setup, optional `typeset`, dark-mode bootstrap, and JS setup snippets.
   - **Input**: `framework` (`astro`, `vanilla`, `nextjs`, `sveltekit`, `vite`, `htmx`, `php`, `wordpress`), `stylePack`, `includeTypeset`, `includeDarkThemeScript`, and optional `components: [...]` for lean granular CSS imports (`basecoat-css/base` + `basecoat-css/styles/<pack>` + `basecoat-css/components/<comp>.css`, plus `bundleTip` for public/CMS CSS trimming) targeting Mobile PageSpeed 100 (automatically pulls `popover.css` for floating primitives `hover-card`/`dropdown-menu`/`combobox`/`select`/`navigation-menu`/`menubar`/`date-picker`, maps `alert-dialog` to `dialog.css`, and omits nonexistent `alert-dialog.css`/`spinner.css`).

8. **`basecoat_quality_inspector`** (alias: `inspect_quality`)
   - **Intent**: Automated audit for HTML, `.astro`, `.php`/`.phtml`, and `.js`/`.ts` client binders or SSR HTML-builder modules (including XML/RSS/Atom/sitemap strings and dynamic `<${tag} ...>...</${tag}>` interpolations) returning a quality score (0-100), syntax violations, accessibility/contrast gaps, 21 layout/theme/a11y/modern-web traps (including `btn-icon-data-attribute`, `premature-css-invalid`, `ime-unsafe-enter-submit`, `a11y-nested-form`, `a11y-heading-in-summary`, and `a11y-redundant-dialog-aria`), and auto-fix suggestions. Single-file audits stay within `1,999` UTF-8 bytes (with per-rule counts and deduplicated aliases); batch audits use `24,000` UTF-8 bytes. Expands Astro frontmatter `const` / multiline ternary class expressions, `class:list={[...]}` branches, template `${...}` class attributes, `<el>.className = ...` assignments, `<style>` selectors in `layouts/`, `components/`, `pages/`, `theme/`, `themes/`, `assets/`, and exported shared project constants across `src/{lib,scripts,components}` statically while enforcing `realpath` + `O_NOFOLLOW` symlink-safe host reads (supporting symlinked project roots, workspace-root fallback, and sanctioned Antigravity `brain/*/scratch/` captures). Supports rendered CMS/SSR live-page mode (`scope: "main"`, `cms: true`, `allowedOrigins`, and automatic `canonical`/`og:url`/`base` same-origin detection) plus zero-JS `<nav class="tabs">`, `<details name>`, and `--slider-value` detection.
   - **Input**: `code` / `html` / `markup`, project `filePath`, batch `filePaths` / pre-read `files` (up to 1,000 files), or inline `snippets` (up to 200 HTML/Astro/PHP/JS/TS strings or `{ id?, label?, code, environment? }`) in one call, optional `projectRoot` (auto-inferred from `.git`/`pnpm-workspace.yaml` when omitted), plus `stylePack` (`mira`/`lyra` default to compact density), `environment` (`html`, `astro`, `js`, `ts`, ...; auto-inferred from `.astro`/`.php`/`.js`/`.ts` paths), `densityProfile`, `scope`, `cms`, `allowedOrigins`, `enforceFsm`, `allowClasses`.

---

## Component & Discovery Tools

9. **`search_components`**: Search compact component summaries across all 71 curated components by intent, query, or `component`/`id`/`componentId`/`name` (returns up to 8 matches).
10. **`get_component_details`** (alias: `get_component_html`): Get one minimal component template, dependencies, and composition tips using `id`, `componentId`, `component`, or `name` for `html`, `astro`, `react`, `vue`, or `svelte` (<= 1999 UTF-8 bytes; empty `{}` returns the 71-component index, ~12.6 KB).
11. **`validate_composition`** (alias: `validate_markup`): Statically check HTML/Astro/PHP/JS/TS source (inline `code`/`html`, workspace `filePath`, or sanctioned `scratch/` path, with `stylePack`, `environment`, `scope`, `cms`, `allowedOrigins`, `allowClasses`) for migration errors, duplicate style packs, unlayered resets, dark-mode `<select>` leaks, semantic rhythm, missing scripts, and nested cards.

---

## Fast One-Shot CLI Mode (Subagents / Swarm / CI)

When a shell worker runs without an attached MCP client, invoke the binary directly instead of writing manual JSON-RPC wrappers:

```bash
basecoat-ui-mcp --version
basecoat-ui-mcp --inspect apps/web/src [--include-scripts] --style-pack mira [--compact] [--enforce-fsm] [--scope main] [--cms]
basecoat-ui-mcp --inspect apps/web/src/pages/example.astro --style-pack mira
basecoat-ui-mcp --call basecoat_component_syntax '{"components":["card","badge"]}'
```

CLI notes (v2.4.0, checked 2026-12-29):
- Both Claude Code (user MCP config `basecoat-ui`) and Antigravity connect directly; if a sandboxed shell worker runs without an attached MCP client, use `--call <tool> '<json>'` or `--project-root <repo> --inspect <file|dir|externalTmpFiles...> [--include-scripts] [--scope main] [--cms]` (batch CLI mode supports up to 1,000 `.astro`/`.html`/`.php` files and `.js`/`.ts` scripts when `--include-scripts` is passed, plus sanctioned Antigravity `brain/*/scratch/` paths via MCP `filePaths`; `--call` auto-resolves repo `projectRoot` from `CLAUDE_PROJECT_DIR`, enclosing `.git`/`pnpm-workspace.yaml`, or absolute JSON `projectRoot`/`filePath`).
- `basecoat_quality_inspector` supports `.php`/`.phtml` templates (`environment: "html"`), `.js`/`.ts` client binders & SSR HTML builders (`environment: "js" | "ts"`, auto-inferred from `.js`/`.mjs`/`.ts`/`.mts` paths; resolves dynamic `<${tag} ...>...</${tag}>` tags cleanly), XML/CDATA (`<?xml?>`, `<![CDATA[...]]>`), and `snippets: [...]` (up to 200 inline strings or `{ id, code }` objects) while discovering `<style>` selectors across `layouts/`, `components/`, `pages/`, `theme/`, `themes/`, and `assets/`, and rejecting symlinks (`O_NOFOLLOW`) or oversized files.
- `basecoat_quality_inspector` catches 21 layout/a11y/modern-web traps (`btn-icon-data-attribute`, `premature-css-invalid`, `ime-unsafe-enter-submit`, `a11y-nested-form`, `a11y-heading-in-summary`, `a11y-redundant-dialog-aria`, `hidden-display-conflict`, `a11y-select-onchange-submit`, `a11y-empty-stretched-link`, `a11y-touch-target-wrap-overlap`, `a11y-listbox-missing-options`, `a11y-label-title-only-hint`, etc.) alongside exact Mira (`data-size="lg"` = `32px`, `form-bar` buttons require `h-9` `36px`) vs Vega (`sm:32px/px-2.5 default:36px/px-2.5 lg:40px/px-4`, set `data-icon` on `.btn` SVGs) proportions.
- `get_fsm_recipe` with `section: "controller"` (without `recipe`) returns all 22/22 FSM controller imports in one call (`<= 1999 B`, `next: null`); pass `recipe` too for the full `<script>` import snippet.
- `basecoat_compose_stack` accepts singular `stack` as well as `stacks: [...]`, and promotes `shell-stacks` IDs such as `editorial-portal-shell` to `shellId` automatically without nesting inside `sidebar-01`.
- `get_component_details` / `get_component_html` / `search_components` all accept `component`; `basecoat_component_syntax` accepts `size` (`xs`, `sm`, `default`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`), surfaces authentic `.hover-card > [data-popover]` and `.calendar` templates plus granular CSS co-dependencies (`71/71` self-audit `100/100` under Mira), and returns Mira (`xs:20px`, `sm:24px`, `default:28px`, `lg:32px`, `form-bar:h-9=36px`; use `h-8` / `data-size="lg"` `32px` when pairing `.touch-target-44` on wrapped `gap-2` chip rows so `6px < 8px`) vs Vega (`sm:32px/px-2.5`, `default:36px/px-2.5`, `lg:40px/px-4`) sizing.
- `get_rhythm_rules` accepts `profile`, `profileId`, `density`, or `densityProfile` (`compact` -> `default`) with `limit` up to `100`, and exposes `requestedProfile`, `resolvedDensity`, and `approvedSpacingSteps`.
- `spacing-rhythm` allows `-m*-px` 1px border overlaps (`-mb-px`, `-mt-px`), `8px`-aligned directional column offsets (`pl-20`, `ml-64`, `ps-16..80`), and non-spacing identifiers (`my-search`, `pt-br`), while flagging structural negative margins (`-mx-2`, `-mx-4`, `-mt-12`). Frontmatter ternaries, `class:list`, and `ui-classes.ts` constants expand automatically; keep `hidden flex flex-col` (not `hidden flex-col`) when JS only toggles `hidden`. Test any markup inline via `basecoat-ui-mcp --call basecoat_quality_inspector '{"code":"<ol class=\"-ml-2 flex\"></ol>","stylePack":"mira"}'`.

---

## Macro Design & Session Tools

12. **`search_macro_blocks`** (alias: `list_blocks`): Search approved macro layout blocks by query, role, family, or tag.
13. **`get_macro_block`**: Retrieve one section of a compiled macro block blueprint.
14. **`begin_design`**: Create an idempotent, persistent design session under the host project root. Requires `designId`, `operationId`, and `profile` (`app-default` or a recipe name such as `workspace-dashboard`).
15. **`get_design_context`**: Read a focused design session view (sessions, overview, decisions, graph).
16. **`apply_design_patch`**: Apply an atomic list of design graph operations with expected revision verification.
17. **`validate_design`**: Validate design session in draft or complete mode.
18. **`get_rhythm_rules`**: Read the effective semantic rhythm profile by family and project overrides.
19. **`get_fsm_recipe`**: Read finite FSM states, events, guards, actions, transitions, or `section: "controller"` (`section: "controller"` lists all 22 controller imports in one call; `limit` up to `100`).

---

## MCP Prompts & Resource Templates

- **Prompts**: `build_page`, `audit_markup`, `build_agent_chat` (composes `message-scroller`, `message`, `bubble`, `trace`, `code-block`, `attachment`, `questionnaire`, `marker`).
- **Resource Templates**:
  - `basecoat://skills/components/{id}` - Per-component skill reference (all 71 components)
  - `basecoat://skills/files/{path}` - Raw markdown files in the skills vault
  - `basecoat://skills/{id}` - Top-level skill guides (`core`, `dashboard`, `charts`)
  - `basecoat://design/{topic}` - `rhythm`, `theming`
  - `basecoat://catalog/{name}` - `components`, `stacks`, `charts`, `rules`, `pages`, `principles` (prefer `basecoat_page_architect({ list: true })`, 5.2 KB, over raw `basecoat://catalog/pages`, 1.72 MiB)
- **Static Resources**: `basecoat://design/rhythm`, `basecoat://design/theming`, `basecoat://integration/frameworks`, `basecoat://project/context`.
