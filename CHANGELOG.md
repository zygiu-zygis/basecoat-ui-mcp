# Changelog

Maintained by **Žygimantas Jasiulionis / Intellmedia**.

## 2.4.0 - 2026-12-29

### Added
- **Basecoat UI 1.5.2 upstream sync** (`dcb9261d0909a5bb11d14caaf19b96c5088db31c`): JS-free `<nav class="tabs">` link navigation (`aria-current="page|true"`), `resizable` `group.refresh()` JS API and dynamic separator preservation, calendar `.cur-month` selector, and explicit per-side tooltip origin fix. Zero removed or renamed components, classes, `data-*` attributes, events, or exports.
- **Dependency refresh**: `@modelcontextprotocol/sdk` `1.32.3`, `@types/node` `^22.20.8` (22.x line matching `engines.node >=22.14.0`), and `tsx` `^4.23.16` (`typescript` stays on `5.9.3`; TS 7.1.2 Go rewrite deferred to a separate PR).

### Fixed
- **Static auditor**: fewer false contrast, emoji, React runtime, and chart container errors on valid markup; `<?php` and `<?=` inside a tag, Astro comments, and escaped HTML in scripts are read correctly; an unclosed tag or quoted attribute that swallows the rest of a file is an error; protocol-relative URLs and JavaScript module imports from a CDN count as `cdn-dependency`; class discovery stays inside `projectRoot` when a source directory is a symlink; hostile 256 KiB inputs no longer stall the audit.
- **Session-mined validator & tool fixes**:
  - `cms: true` allowlists standard WordPress/WooCommerce classes (`attachment-*`, `input-text`, `item-\d+`) to prevent false `invalid-basecoat-class` errors (M-01).
  - `emoji-usage` masks HTML comments and `<script>`/`<style>` blocks and reports the offending codepoint (M-02).
  - `basecoat_quality_inspector` includes per-rule violation counts and avoids duplicating `ariaOmissions`/`autoFixSuggestions` aliases inside tight `1,999 B` budgets (M-03, M-04).
  - `basecoat_rules_enforcer` truncates at word boundaries with `truncated`/`next` cursor metadata (M-06).
  - `basecoat_creative_director` truncates at word boundaries and labels `4px (p-1 / gap-1)` as `compact density only` (M-07).
  - `<nav class="tabs">` link navigation no longer triggers false `missing-js-module` / `missing-js-runtime` warnings (M-09).
  - `basecoat_component_syntax` inserts `data-state` before the self-closing `/>` on `slider` (M-10).
  - Prose mentions like `useState(` inside HTML text no longer trigger `react-runtime` errors (M-11), and unclosed `<!--`, `<script>`, or `<style>` blocks are flagged instead of swallowing the rest of the file (M-12).
  - `ValidateCompositionSchema` accepts the advertised `markup` alias (A-04), and `unknownParamError` caps Levenshtein edit distance to suppress unrelated `Did you mean` suggestions (A-05).
- **Build & integrity gates**: `npm run build` cleans `dist/` before compiling to prevent stale leftover files (A-01; the 3 JSON files re-emitted by `tsc` are runtime-required static imports matching `src/`); `verify-catalog-counts.mjs` checks `markup_template` instead of nonexistent `templates.{html,astro}`, and `space-y-4` is replaced with `flex flex-col gap-4` in `data-table` and `FRM-04` (A-02).
- **Macro sessions**: `begin_design` accepts `app-default` and every recipe name; `get_macro_block` pages every section; a patch replayed with its `operationId` returns the stored receipt; a revision conflict reports the current revision; session files over 16 MiB are refused with `FILE_TOO_LARGE`.
- **Stage tools**: `basecoat_compose_stack` keeps every requested stack and never cuts markup at the 24,000 B budget; `basecoat_get_chart_blueprint` replies stay complete; `basecoat_component_syntax` returns the component script for React, Vue, and Svelte; `basecoat_setup_config` rejects an unknown framework instead of returning the Astro setup; `.vue` and `.svelte` files are no longer audited as React modules.
- **Catalog, Skill Vault & docs**: `sidebar-13`, `command-palette-dialog`, `multi-step-wizard-modal`, and `confirmation-alert-dialog` stay closed until opened and have a wired opener; `skills/basecoat/components/command.md` (`<div class="command">` with `command` recipe) and `alert.md` (`<h2>`/`<section>`) align with `src/registry/components.json` (M-13); skill examples that the auditor rejected are corrected against the registry; the dark-mode bootstrap follows the OS when `system` is stored; clarified single-file `basecoat_quality_inspector` (`1,999 B`) vs batch/Stage 1-4 (`24,000 B`) budgets (M-05), empty-`{}` `get_component_details` index exception (A-08), exact counts (`22` FSM recipes, `109` Skill Vault markdown files, A-09), and `basecoat_page_architect({ list: true })` over raw `basecoat://catalog/pages` (A-07).
- **Rules & docs**: tool descriptions, prompts, rule files, and resource tables match the behavior of the server.

### Changed
- The integrity gate counts catalog entries instead of trusting the declared totals.

### Deferred
- Negative margin alignment policy for optical utilities like `-ml-2` (M-08).
- Chart catalog regeneration for `charts-catalog.json` / `list_charts` pagination (M-14).
- Raw `basecoat://catalog/pages` 1.72 MiB resource payload (A-07; use `basecoat_page_architect({ list: true })` instead).
- Upstream literal repository URL in `src/registry/schema.ts` validation schema (A-06).
- TypeScript 7.1.2 Go compiler rewrite (kept on `5.9.3` for `v2.4.0`).

## 2.3.3 - 2026-12-18

### Added
- **5 Modern Web Platform Static Audit Traps (`src/tools/validate.ts`, `src/tools/quality-inspector.ts` -> 21 Traps Total)**:
  - `premature-css-invalid`: warns on raw `:invalid` selectors on `input`/`select`/`textarea` that flash red before user interaction finishes, recommending `:user-invalid` or `[aria-invalid="true"]`.
  - `ime-unsafe-enter-submit`: warns on custom `keydown` `Enter` submission scripts lacking `!event.isComposing` (protecting IME text composition in chat composers and search bars).
  - `a11y-nested-form`: errors on nested `<form>` inside `<form>` (invalid HTML5).
  - `a11y-heading-in-summary`: warns on `<h1>`-`<h6>` or `role="heading"` inside `<summary>` (dropped by JAWS/TalkBack because `<summary>` exposes `role="button"`).
  - `a11y-redundant-dialog-aria`: warns on redundant `role="dialog"` or `aria-modal` attributes on native `<dialog>` elements.
- **4 Implementation Rules & 2 Creative Principles (`implementation-rules.json`, `rules-enforcer.ts`, `creative-director.ts`, `creative-principles.json`)**:
  - Added `TW4-10` (`text-balance`, `text-pretty`, `text-box: trim-both cap alphabetic`, `overflow-clip`, `content-visibility: auto`), `FSM-04` (`!event.isComposing`, `interpolate-size: allow-keywords`, `prefers-reduced-motion`), `SEM-03` (`<dialog closedby="any">`, `command="show-modal"`, `<search>`, `hidden="until-found"`, clean `<summary>`), and `A11Y-03` (`:user-invalid`, bounded `field-sizing: content`, `<meta name="text-scale" content="scale">`, unnested `<form>`), bringing total rules to `40`.
  - Added `BC-18` and `BC-19` to `CREATIVE_PRINCIPLES` plus Modern Web typography, motion, and experience guidance.
- **Skill Vault & Prompt Alignment (`skills/basecoat/*`, `src/server/index.ts`, `.claude/rules/basecoat.md`, `templates/cursor/basecoat-designer.mdc`, `README.md`, `ARCHITECTURE.md`)**:
  - Documented `closedby="any"` / `command="show-modal"`, `<summary>` heading avoidance, `:user-invalid`, `field-sizing-content`, `!event.isComposing` in `build_agent_chat`, `text-balance`/`text-pretty`/`text-box`, and `<meta name="text-scale" content="scale">`.

## 2.3.2 - 2026-12-18

### Added
- **First-Class `php` / `wordpress` Setup & `btn-icon-data-attribute` Trap (`src/tools/setup-config.ts`, `src/tools/quality-inspector.ts`, `src/server/stdio.ts`)**:
  - Added `framework: "php" | "wordpress"` and `environment: "php"` to `basecoat_setup_config` with `@tailwindcss/cli`, `@source` template scanning, `wp_enqueue_style` cache-busting, and `bundleTip` guidance for ultra-lean public/CMS CSS bundles.
  - Added `btn-icon-data-attribute` (16th layout/a11y trap) to flag labeled `.btn` elements whose inline `<svg>` lacks `data-icon="inline-start|inline-end"` (which causes asymmetric optical padding in Vega/Mira) and clarified Vega `.btn` padding + `data-icon` notes in `basecoat_component_syntax` `sizeHeights`.
  - Added `--scope <document|main>`, `--cms`, and `.php`/`.phtml` scanning to `basecoat-ui-mcp --inspect`.
- **MCP Descriptions, Prompts, & Skill Vault Alignment (`src/server/index.ts`, `skills/basecoat/SKILL.md`, `skills/basecoat/mcp.md`, `.claude/rules/basecoat.md`, `templates/cursor/basecoat-designer.mdc`, `README.md`, `ARCHITECTURE.md`)**:
  - Updated MCP tool descriptions, prompts (`build_page`, `audit_markup`), `MACRO_INSTRUCTIONS`, Skill Vault docs, and Cursor/Claude rules to cover Stage-1 `basecoat_setup_config`, `php`/`wordpress`, `scope: "main"`, `cms: true`, sanctioned `scratch/` reads, and 16 layout/a11y traps.

### Fixed
- **Sanctioned Scratch & Workspace-Root `filePaths` Containment (`src/server/index.ts`)**:
  - Allowed `filePath`/`filePaths` reads from sanctioned Antigravity scratch directories (`~/.gemini/antigravity/brain/<convId>/scratch` or `ANTIGRAVITY_SCRATCH_DIR`) and workspace-root fallback when `projectRoot` targets a theme subdirectory while keeping `realpath` containment, `O_NOFOLLOW`, symlink refusal, and `..` traversal rejection intact.
- **Rendered CMS/SSR Live-Page Audit Mode (`src/tools/validate.ts`, `src/tools/quality-inspector.ts`, `src/server/index.ts`)**:
  - Added `scope: "main"` (line-preserving `<main>` isolation), `cms: true` (masking `.gform_wrapper`, `.wpcf7`, `#wpadminbar`, and WordPress `*-inline-css` core resets), and `allowedOrigins` + automatic `canonical`/`og:url`/`base` same-origin detection so self-hosted site assets do not fail `cdn-dependency` and HTML prose does not trigger `runtime-network`.
  - Expanded `buildProjectCache` CSS discovery to cover `theme/`, `themes/`, `assets/`, `css/`, and root depth-2 stylesheets, and inferred `html` environment for `.php`/`.phtml` files.
- **Smart Accordion & Range Controller Detection + Environment-Accurate Warnings (`src/tools/validate.ts`)**:
  - Skipped `missing-js-module` / `missing-js-runtime` when `.accordion` uses native `<details name="...">` or `data-multiple`, or when `input[type="range"]` is paired with an inline `--slider-value`/`--range-fill` script, and tailored non-Astro `missing-js-module` messages to HTML/bundled contexts.
- **Transparent `get_rhythm_rules` Alias & Spacing Metadata (`src/semantics/tools.ts`)**:
  - Exposed `requestedProfile`, `resolvedDensity`, and `approvedSpacingSteps` when profile/density aliases (such as `comfortable` or `mira`) map to `default`.
- **Skill & Rule Workflow Guidance (`skills/basecoat/SKILL.md`, `.claude/rules/basecoat.md`)**:
  - Added `basecoat_setup_config` to Stage 1, batch `basecoat_component_syntax` + zero-JS pattern guidance to Stage 3, and `scope`/`cms`/`allowedOrigins`/`scratch` inspection notes to Stage 4.

## 2.3.1 - 2026-12-14

### Security
- **Symlink & Pre-Read Size Hardening (`src/server/index.ts`, `src/server/stdio.ts`, `src/tools/validate.ts`)**:
  - Enforced `realpath` root containment, `lstat` symlink refusal, pre-read size bounds, and `O_NOFOLLOW | O_NONBLOCK` file descriptors across `resolveEffectiveRoot`, `resolveSourceInput`, and batch `filePaths` reads while preserving symlinked workspace roots (`@github/...`).
- **Public Repository Privacy & Community Hygiene (`.gitignore`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`)**:
  - Untracked workstation-only `.claude/settings.json`, `.mcp.json`, and `.openviking/config.json`, added `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`, and removed obsolete scratch/planning docs.

### Fixed
- **Authentic `hover-card` & `calendar` + 71/71 Component `100/100` Self-Audit (`src/registry/components.json`, `src/tools/component-syntax.ts`, `src/tools/setup-config.ts`)**:
  - Replaced legacy `hover-card` and `calendar` mockups with Basecoat 1.4.5 `.hover-card > [data-popover]` and `.calendar` contracts, eliminated `space-y-*` and `fsm-data-state-missing` across `dialog`/`alert-dialog`/`drawer`/`sheet`/`date-picker`/`popover`/`field-group`/`form`/`separator`/`sonner`/`carousel`/`menubar`, omitted non-existent `alert-dialog.css`/`spinner.css`, and auto-included `popover.css` / `dialog.css` granular CSS co-dependencies.
- **Dynamic Tag Interpolation in JS/TS SSR Builders (`src/tools/html.ts`)**:
  - Added `<${tag} ...>...</${tag}>` dynamic tag resolution in `extractJsHtmlChunks` and `parseHtmlWithDiagnostics` so TypeScript/JS SSR HTML builders with computed tag names score `100` without `html-parser-invalid-tag-name` warnings.
- **8px-Aligned Directional Column Offsets & Editorial Guidance (`src/tools/validate.ts`, `src/tools/creative-director.ts`)**:
  - Allowed `16`, `20`, `24`, `56`, and `80` on directional `[mp][selr]-*` offsets (`pl-20` etc.) and separated editorial portal layout guidance (`48rem`, day/topic `.card` groups) from SaaS hairline workspaces (`64rem`).
- **Basecoat 1.4.5 Migration Across All 84 Macro Blocks (`src/macros/authoring/blocks/*.json`, `src/macros/registry.snapshot.json`)**:
  - Migrated all legacy `btn-*`, `badge-*`, `input-sm`, `.card.border`, and emoji tokens to Basecoat 1.4.5 attributes, enforced by `verify-catalog-counts.mjs`.

### Changed
- **58%+ Leaner npm Package (`charts-catalog.json`, `tsconfig.json`, `package.json`)**:
  - Removed redundant `svgFrameworks` duplication (-2.24 MB), dropped duplicate `dist/` JSON copies and orphaned `src/macros/generated/registry.snapshot.json`, and tightened `package.json` `files` to ship runtime JSON snapshots/catalogs only.

## 2.3.0 - 2026-12-14

### Added
- **6 Round-2 Layout & Accessibility Traps (`src/tools/validate.ts`, `src/tools/quality-inspector.ts`)**:
  - `hidden-display-conflict`: flags `hidden flex-col` / `hidden grid-cols-*` without explicit `flex`/`grid` (exempting `[role="tooltip"]` and `[hidden]`).
  - `a11y-select-onchange-submit`: flags `<select onchange="this.form.submit()">` / location navigation (WCAG 3.2.2 On Input).
  - `a11y-empty-stretched-link`: flags empty `<a class="after:inset-0">` links whose focus ring collapses to `0px`.
  - `a11y-touch-target-wrap-overlap`: flags `< 32px` wrapped `.touch-target-44` chips in `gap-2` rows (`>= 10px` hit-target steal).
  - `a11y-listbox-missing-options`: errors when `role="listbox"` contains static children without `role="option"`.
  - `a11y-label-title-only-hint`: flags non-focusable `<label title="...">` hover-only form requirements.
- **Component & Page `.astro` Cache Discovery (`src/tools/validate.ts`)**:
  - Expanded `buildProjectCache` from `layouts/` (cap 8) to `layouts/`, `components/`, and `pages/` `.astro` `<style>` blocks (cap 120) and raised script file cap to 80, eliminating false unknown-class warnings during snippet inspections.
- **CLI `--include-scripts` Mode (`src/server/stdio.ts`)**:
  - Added `--include-scripts` to `basecoat-ui-mcp --inspect <dir>` to audit `.astro`, `.html`, `.js`, `.mjs`, and `.ts` files together (skipping `.d.ts` and test files).
- **XML/CDATA & Rules Enforcer JS/TS Support (`src/tools/html.ts`, `src/tools/rules-enforcer.ts`)**:
  - Skipped `<?...?>` XML processing instructions and `<![CDATA[...]]>` blocks cleanly, preserved placeholder `textContent` on quoted template expressions (`${esc(title || "")}`), tolerated bare technical arrows (`U+2194` without `U+FE0F`) and JS comments in `emoji-usage`, and added `js`/`ts` environments to `basecoat_rules_enforcer`.
- **3 New Implementation Rules (`src/data/catalog/implementation-rules.json`)**:
  - Added `TW4-09`, `FSM-03` (`composedPath()` + `.focus-ring-inset`), and `A11Y-02` (`totalRules: 36`).

### Fixed
- **Mira `inline-control-height-mismatch` Accuracy (`src/tools/validate.ts`, `src/tools/quality-inspector.ts`, prompts/docs)**:
  - Aligned validator and guidance with actual Mira CSS: `.btn[data-size="lg"]` is `32px` (`h-8`), so `h-9` (`36px`) form bars require explicit `h-9` on sibling buttons rather than `data-size="lg"`.
  - Removed remaining stale `lg=36px` references across `build_page`, `creative-director.ts`, `theming.ts`, skills, rules, Cursor template, and `README.md`.

## 2.2.4 - 2026-12-14

### Added
- **First-Class `.js`/`.ts` Client Binder & SSR HTML-Builder Auditing (`src/tools/html.ts`, `src/tools/validate.ts`, `src/tools/quality-inspector.ts`, `src/server/index.ts`, `src/server/stdio.ts`)**:
  - Added `'js'` and `'ts'` target environments (auto-inferred from `.js`/`.mjs`/`.cjs` and `.ts`/`.mts`/`.cts` paths across `basecoat_quality_inspector`, `validate_composition`, `validate_markup`, and `--inspect`).
  - Added regex/comment-aware JS module HTML extraction (`scriptModule: true`) covering template literals, nested `.map(...)` HTML fragments, HTML attribute `${...}` interpolations (`class="${TEXT_META} md:pt-1"`), and DOM `<el>.className = ...` assignments with line-accurate diagnostics while suppressing split-tag `html-parser-*`, TypeScript generic `react-runtime`, and helper `runtime-network` false positives.
- **Universal Project Script Constant Discovery (`src/tools/validate.ts`)**:
  - Removed the `/(?:class|style|ui)/i` filename gate on exported constant indexing across `src/{lib,scripts,components}` so arbitrary helper modules such as `internal-cross-links.ts` resolve statically without `invalid-basecoat-class`.

### Fixed
- **Exact Mira `.btn[data-size="lg"]` Height Contract (`src/tools/component-syntax.ts`, `src/server/index.ts`, docs & rules)**:
  - Aligned Mira button height metadata to `xs:20px sm:24px default:28px lg:32px` (`form-bar:h-9=36px`) vs Vega `sm:32px default:36px lg:40px`.

## 2.2.3 - 2026-12-14

### Added
- **Single-Call FSM Controller Catalog (`src/semantics/tools.ts`)**:
  - Raised `get_fsm_recipe` `limit` ceiling from `32` to `100` and returned compact `{ id, js }` rows (with `prerequisite: "basecoat-css/basecoat"`) when listing `section: "controller"` without a specific `recipe`, delivering all 22/22 FSM controller imports in one call (`<= 1999 B`, `next: null`) while preserving full `scriptSnippet` and `usageNote` output when `recipe` is specified.
- **Batch `snippets` Audit Mode (`src/tools/quality-inspector.ts`, `src/server/index.ts`)**:
  - Added `snippets` (up to `200` inline HTML/Astro strings or `{ id?, label?, code, environment? }` objects) to `basecoat_quality_inspector`, returning compact per-snippet `results` (`id`, `score`, `grade`, `valid`, `errors`, `warnings`, `rules`) alongside aggregate batch metrics and `problemFiles`.

### Fixed
- **CLI `--call` Scratchpad & Subdirectory `projectRoot` Inference (`src/server/stdio.ts`)**:
  - Automatically inferred enclosing `.git`/`pnpm-workspace.yaml` repository roots (or `CLAUDE_PROJECT_DIR`, absolute `projectRoot` / `filePath` / `filePaths` JSON args) during one-shot `basecoat-ui-mcp --call` invocations so subagents running from `/tmp` scratchpad directories still discover host CSS classes and shared `ui-classes.ts` constants.

## 2.2.2 - 2026-12-14

### Added
- **Ternary, Logical & `class:list` Branch Inspection (`src/tools/html.ts`, `src/tools/validate.ts`, `src/tools/quality-inspector.ts`)**:
  - Expanded static class inspection across multiline Astro frontmatter ternary constants (`const row = isRow ? "..." : "..."`), inline `cond && "..."` expressions, and `class:list={[...]}` arrays/objects while isolating mutually-exclusive branches so `border-t` in branch A never collides with `card` in branch B, and optional centered branches (`isCentered && "text-center"`) do not trigger false `everything-centered` warnings.
- **`basecoat_compose_stack` `stack` Alias & Shell Promotion (`src/tools/compose-stack.ts`)**:
  - Added singular `stack` alias and automatically promoted `shell-stacks` IDs (`editorial-portal-shell`, `ai-agent-studio-shell`, etc.) passed via `stack` or `stacks: [...]` directly to `shellId` instead of wrapping them inside `sidebar-01`.
- **1,000-File Batch Cap**:
  - Raised `filePaths` and `files` limits on `basecoat_quality_inspector` from `200` to `1000`.

### Fixed
- **Non-Spacing Identifier Guard (`src/tools/validate.ts`)**:
  - Restricted `spacing-rhythm` token matching to real spacing values (digits, `px`, `auto`, `full`, `screen`, `[...]`, `space-*-reverse`) so unrelated custom tokens such as `my-search`, `my-feature`, and `pt-br` never trigger false spacing warnings.

## 2.2.1 - 2026-12-14

### Added
- **Shared Helper Module `ui-classes.ts` Constant Discovery (`src/tools/html.ts`, `src/tools/validate.ts`, `src/tools/quality-inspector.ts`)**:
  - Extracted reusable `extractTopLevelStringConsts` and cached `discoverProjectStringConsts(projectRoot)` so exported class constants in `*class*.ts` / `*style*.ts` / `*ui*.ts` (e.g. `apps/web/src/lib/ui-classes.ts`) expand statically inside `<Tag class={SHARED_CONST}>` and template expressions alongside Astro frontmatter constants.
- **Full Catalog Resource Shards & Sharpened MCP Metadata (`src/server/index.ts`)**:
  - Exposed `basecoat://catalog/pages` (`page-architectures.json`, 211 blueprints) and `basecoat://catalog/principles` (`creative-principles.json`, 11 groups).
  - Updated `MACRO_INSTRUCTIONS`, `ListTools` tool descriptions, and `build_page` / `audit_markup` prompts to advertise the 211 blueprints, `< 85 KB` granular CSS mode, batch `filePaths`/`files`, `size` + Mira/Vega height map, `component` symmetry, and Basecoat 1.4.5 layout/theme traps.
- **Canonical Docs & Rules Alignment**:
  - Synced `README.md`, `AGENTS.md`, `docs/RUNBOOK-OPS.md`, `.claude/rules/basecoat.md`, `.claude/rules/mcp-pitfalls.md`, `templates/cursor/basecoat-designer.mdc`, `skills/basecoat/SKILL.md`, `skills/basecoat/mcp.md`, and `skills/basecoat-dashboard/SKILL.md`.

## 2.2.0 - 2026-12-14

### Added
- **Parameter Symmetry & Cross-Namespace Hints Across Sibling Tools**:
  - `get_component_details`, `get_component_html`, and `search_components` (`src/server/index.ts`, `src/tools/search.ts`) now accept `component` alongside `id` / `componentId` / `name`.
  - `basecoat_component_syntax` (`src/tools/component-syntax.ts`) now accepts `size` (`xs`, `sm`, `default`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`), applies `data-size="<size>"` in both single and batch modes, and returns compact Mira vs Vega height guidance (`sizeHeights`) on `button`.
  - `get_rhythm_rules` (`src/semantics/tools.ts`) now accepts `profileId`, `density`, and `densityProfile` aliases for `profile` and raises `limit` from `32` to `100`.
  - `basecoat_page_architect` (`src/tools/page-architect.ts`) automatically lists filtered blueprints when `shellKind` or `saasArchetype` is passed without `list: true`, and throws an explicit `basecoat_compose_stack` hint when a shell or stack ID is mistakenly passed as `pageId`.
- **Pre-Read Batch `files` Support & External Scratchpad CLI `--inspect` (`src/tools/quality-inspector.ts`, `src/server/index.ts`, `src/server/stdio.ts`)**:
  - `basecoat_quality_inspector` now accepts `files: [{ filePath, code, environment? }]` audited against `projectRoot` CSS and DOM hooks.
  - Multi-file and directory CLI `--inspect` targets outside `--project-root` (e.g. scratchpad or `/tmp` drafts) now inspect cleanly via `files` while still discovering repo CSS classes and scripts from `projectRoot`.
- **Astro Frontmatter `const` Class Resolution (`src/tools/html.ts`)**:
  - Extracts top-level frontmatter string constants (`const cls = "..."` / `` `...${base}` ``) and resolves `class={cls}` and ``class={`btn ${cls}`}`` expressions into inspected element `classes`.

### Fixed
- **1px Hairline Border Overlap (`src/tools/validate.ts`)**:
  - `spacing-rhythm` now allows 1px negative margin overlaps (`-mb-px`, `-mt-px`, `-mx-px`, `-my-px`, `-ml-px`, `-mr-px`, `-ms-px`, `-me-px`) used by active tabs while continuing to flag structural negative margins (`-mt-12`, `-mx-4`, `-ml-2`).

## 2.1.0 - 2026-12-14

### Added
- **Batch Multi-File Inspection & Smart Monorepo `projectRoot` Inference (`src/server/index.ts`, `src/tools/quality-inspector.ts`, `src/server/stdio.ts`)**:
  - Added `projectRoot` and `filePaths` (up to 200 HTML/Astro files in one call) to `basecoat_quality_inspector`, plus `projectRoot` on `validate_composition` / `validate_markup`.
  - When stdio MCP runs from `$HOME` or a parent workspace without matching `--project-root`, `filePath` / `filePaths` automatically infer the enclosing `.git` / `pnpm-workspace.yaml` / `package.json` project root so `global.css` and DOM hook discovery work without manual flags.
  - Added `basecoat-ui-mcp --version` (`-v`, exit 0) and directory / multi-file batch mode for `--inspect <dir|file...>`.
- **Single-Call Full Listing & Filtering in `basecoat_page_architect`**:
  - `basecoat_page_architect({ list: true })` now returns all 211 `pageIds` in a single call (`<= 24 KB`) and supports filtering by `shellKind` and `saasArchetype`, while keeping explicit `limit <= 60` paginated under `MAX_DETAIL_BYTES` (`1,999 B`).
- **Basecoat 1.4.5 Layout & Theme Trap Rules + `.js`/`.mjs` DOM Hook Discovery (`src/tools/validate.ts`)**:
  - Added `card-max-w-prose`, `fieldset-items-center`, `field-role-group-direction`, `secondary-card-surface-collision` (`--secondary` equal to `--card`), `monolithic-basecoat-css` (`info`), `select-webkit-appearance`, `inline-control-height-mismatch` (flex rows and multi-column grid bars), `grid-child-min-w-0`, and `a11y-nested-interactive`.
  - Extended `discoverProjectCssClasses(projectRoot)` to scan `.ts`, `.js`, and `.mjs` files across `lib/`, `scripts/`, and `components/` (including `.className = "..."`).

### Fixed
- **Rhythm Profile Schema Consistency (`src/semantics/tools.ts`)**: `get_rhythm_rules` now accepts documented profile aliases (`compact`, `comfortable`, `standard`, `spacious`, and style packs `vega..rhea` / `kanso`) instead of throwing `NOT_FOUND`.
- **Inspector Suggestion Deduplication (`src/tools/quality-inspector.ts`)**: Deduplicated `autoFixSuggestions` by rule to reduce premature `truncated: true` truncation under the 1,999-byte budget.

## 2.0.0 - 2026-12-14

### Added
- **Full 71/71 Basecoat UI 1.4.5 Coverage Across Stacks & Page Blueprints**:
  - Expanded `src/data/catalog/component-stacks.json` from 45 stacks (7 categories) to **62 stacks (9 categories)** by adding `saas-workspace-stacks` (8 enterprise stacks: billing/usage, RBAC team directory, API keys + OTP, scheduling calendar, onboarding accordion, command/menubar toolbar, preferences form, audit log inspector), `ai-agent-stacks` (4 AI stacks covering all 9 Basecoat 1.4.5 chat/agent primitives), and 5 new shells (`saas-multi-tenant-shell`, `ai-agent-studio-shell`, `saas-settings-billing-shell`, `saas-inbox-triage-shell`, `editorial-portal-shell`).
  - Added dedicated `saasArchetype` scaffolds (`saas-ai-agent`, `saas-analytics`, `saas-data-crud`, `saas-settings-billing`, `saas-split-inbox`, `saas-general`) in `basecoat_page_architect` and enriched `page-architectures.json` to cover **71/71** Basecoat components.
  - Added shorthands/slot mappings (`agent`, `trace`, `composer`, `questionnaire`, `billing`, `rbac`, `api-keys`, `calendar`, `onboarding`, `toolbar`, `preferences`, `audit`) in `basecoat_compose_stack`.
- **Integrity Gate & Tests**: Updated `scripts/verify-catalog-counts.mjs` to enforce 71/71 coverage across both stacks and blueprints; added `tests/kaizen-v200-saas-full-coverage.test.ts`.

### Fixed
- **7 Real-World Astro/SSR Validation Precision Fixes**:
  - `src/tools/html.ts`: Fixed dynamic JSX/Astro attribute dropping (`alt={alt}`, `aria-controls={id}` now preserve `"{dynamic}"` instead of causing false `a11y-img-alt` or `a11y-aria-controls-binding`).
  - `src/tools/validate.ts`:
    - Used sRGB gamma compositing for alpha colors (`bg-black/70` + `text-white` now passes AAA contrast instead of failing under linear luminance).
    - Allowed `border-[var(--tooltip-border)]` CSS custom properties in `ARBITRARY_COLOR` while keeping hex/rgb/hsl/oklch forbidden.
    - Exempted `isAstro` host templates from offline `runtime-network` and component-scoped `<style>` `unlayered-css-reset` (while keeping raw HTML checks strict and still checking `<style is:global>`).
    - Extended `discoverProjectCssClasses(projectRoot)` to scan `<style>` inside `layouts/*.astro` (e.g. `.table-wrap`) and TS DOM selector hooks (`querySelector`/`.classList` in `src/lib/*.ts`, inline `<script>`), and recognized `.table-wrap`/`.table-wrapper`/`.typeset-scroll` as valid table overflow containers.
  - `src/tools/quality-inspector.ts` & `src/server/index.ts`: Added `QUALITY_INSPECTOR_MAX_BYTES = 524_288` (`512 KiB`) for full-page `--inspect` / `basecoat_quality_inspector` audits while keeping `validate_composition` at `262_144`.

## 1.9.3 - 2026-12-14

### Fixed
- `src/data/catalog/page-architectures.json` & `src/data/catalog/creative-principles.json`: Stripped upstream `components/` prefixes before Basecoat 1.4.5 component mapping so every single one of the 211 blueprints now returns populated `suggestedComponents` (9+ verified Basecoat IDs per page) instead of `[]`, and replaced remaining non-Basecoat prose idioms (`drawer`/`navbar`/`join`/`radio-backed panels`) with pure Basecoat UI 1.4.5 idioms (`.sidebar`, `<dialog class="sheet">`, `.button-group`, `role="tablist"` tabs).
- `scripts/verify-catalog-counts.mjs` & `tests/kaizen-v192-blueprint.test.ts`: Asserted non-empty valid Basecoat `suggested_component_ids` across all 211 blueprints.

## 1.9.2 - 2026-12-14

### Fixed
- `src/server/stdio.ts`: Replaced `readFileSync(0, 'utf8')` with async `readStdinUtf8()` streaming for `--inspect -`, preventing Linux `EAGAIN` failures on >64 KB piped SSR pages.
- `src/tools/html.ts`: Supported JSX/Astro fragments (`<>` / `</>`) and self-closing `<script ... />` / `<style ... />` tags without triggering false `unclosed-tag` or `invalid-tag-name` diagnostics.
- `src/tools/validate.ts` & `src/tools/quality-inspector.ts`:
  - Added cached `discoverProjectCssClasses(projectRoot)` auto-discovery so project CSS classes (e.g. `.calendar-day` in `global.css`) pass `invalid-basecoat-class` without manual `allowClasses`.
  - Deduplicated `dynamic-attributes` to once per document in `validateComposition` and mapped it to `info` in `basecoat_quality_inspector` so clean `.astro` files score `100 A` instead of losing points to static template expressions.

### Added
- **211 Page Blueprints in `basecoat_page_architect` (`src/data/catalog/page-architectures.json`)**: Ported `daisyui-blueprint` page blueprints mapped cleanly to Basecoat 1.4.5 components and `shellKind` (`editorial`, `marketing`, `auth`, `workspace`), plus `pageId`, `list`, `limit`, `offset`, `antiSlopRequirements`, and non-sidebar editorial/marketing scaffolds within the 1999-byte budget.
- **Expanded `basecoat_creative_director` (`src/data/catalog/creative-principles.json`)**: Ported 11 creative principle groups adding topics `anti-slop` (`originality_evidence`), `composition`, `icons`, `images`, `motion`, `experience`, `design-trends` (Swiss Style), and `trend: true`.
- **Workflow Ergonomics (`compose_stack`, `get_fsm_recipe`, `apply_design_patch`)**: Added `list` and `includeController` (granular Basecoat `<script>` modules + `#toaster` dedupe + `chartBlueprints`) to `basecoat_compose_stack`; `section: "controller"` + wiring metadata to `get_fsm_recipe`; optional `expectedRevision`/`operationId` and cross-namespace hints to `apply_design_patch`.
- Integrity checks in `scripts/verify-catalog-counts.mjs` and regression tests in `tests/kaizen-v192-blueprint.test.ts`.

## 1.9.1 - 2026-12-14

### Fixed
- `basecoat_setup_config`: Removed duplicate `@import "basecoat-css";` when emitting style pack CSS and added optional `components` parameter for lean per-component CSS imports (`basecoat-css/base`, `basecoat-css/styles/<pack>`, `basecoat-css/components/<comp>.css`).
- `src/tools/html.ts`: Accumulated direct `textContent` on `HtmlNode`, improved `.astro` `---` frontmatter stripping, and exempted non-tag `<` expressions (such as `{count < 5}`) while keeping invalid tag diagnostics.
- `basecoat_rules_enforcer`, `basecoat_quality_inspector`, and markup validation:
  - Fixed `kpi-metric-tabular-nums` / `MET-01` to inspect direct element text (`textContent`) and ancestor `tabular-nums` instead of flagging `<h1>`/`<h2>` headings with `text-2xl`/`text-3xl`.
  - Fixed `react-runtime`/`runtime-network` and `cdn-dependency` false positives on `.astro` frontmatter, PascalCase Astro server components, and `<link rel="canonical" href="https://...">`.
  - Added `duplicate-style-pack-import` warning, allowed `typeset-scroll`/`not-typeset`/`scrollbar-thin` and local `<style>` scoped classes, and fixed resting-light / `bg-*/alpha` WCAG & APCA contrast evaluation.
- `scripts/sync-local-skills.mjs`: Replaced destructive `rmSync` directory deletion with atomic in-place sync.

### Added
- CLI inspection & direct tool invocation in `src/server/stdio.ts`: `--help`/`-h`, `--inspect <file|-> [--style-pack ...] [--compact] [--enforce-fsm]`, and `--call <toolName> ['{...}']` alongside stdio MCP mode.
- Ergonomic tool parameters and discoverability: `filePath` (auto-infers `astro`), `stylePack`, `allowClasses`, `intent` & topic aliases (`spacing`, `rhythm`, `colors`, `theming`, `kanso`, `prose`), batch `components` lookup (24 KB budget with `remainingIds`), DaisyUI migration hints, and cross-namespace stack/block hints.
- Regression tests in `tests/kaizen-v191-ergonomics.test.ts` and updated `skills/basecoat/mcp.md`.

## 1.9.0 - 2026-12-13

- **Basecoat UI 1.4.5 Catalog Expansion (62 -> 71 Curated Components)**:
  - Synced upstream registry against Basecoat 1.4.5 (`21df3387d96586bbc63d4329f619ad44ce6f3489`) and updated `MCP_ONLY_LEAVES` to only true MCP-authored leaves (`field-group`, `form`, `segmented-toggle`, `sonner`, `svg-area-chart`).
  - Curated 9 new official Basecoat 1.4.5 AI/agent chat and trace primitives: `attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, and `trace` across `components.json`, `components-catalog.json`, and `skills/basecoat/components/*.md` (105+ skill markdown files).
  - Updated existing components (`sheet`, `carousel`, `context-menu`, `date-picker`, `input-otp`, `menubar`, `navigation-menu`, `resizable`, `button`, `button-group`, `select`, `theme-switcher`, `field`, `alert-dialog`) to Basecoat 1.4.5 (`class="btn"` + `data-variant`/`data-size`, native `<dialog class="sheet">` via `basecoat-css/drawer`, `<dialog class="alert-dialog">`, `deferMutations()`, `initAll({ force: true })`, `typeset.css`, and `node_modules/basecoat-css/templates/{nunjucks,jinja}`).
  - Fixed `sheet` component ID resolution so `sheet` resolves directly to `sheet` instead of `drawer`, and expanded search synonyms and aliases (`chat-bubble`, `chat-message`, `agent-trace`, `code`, `file-attachment`, `survey`, `rtl`, `chat-scroller`).
  - Added `skillUri` (`basecoat://skills/components/<id>`) to `basecoat_component_syntax` responses while keeping `get_component_details` at or below 1,999 UTF-8 bytes across all 71 components and 5 environments.
- **Clean 22-Tool MCP Surface, Prompts & Resource Templates**:
  - Exposed only the 22 canonical tools in `ListTools` (removing client-name test overrides and private SDK handler hacks) while dispatching all symmetrical `CallTool` aliases (`setup_config`, `get_page_architect`, `enforce_rules`, `get_creative_direction`, `compose_stack`, `get_component_syntax`, `list_charts`, `get_chart_blueprint`, `inspect_quality`, `get_design_rules`, `list_blocks`, and `basecoat_*` prefixes).
  - Added 3 MCP Prompts (`ListPrompts` / `GetPrompt`): `build_page`, `audit_markup`, and `build_agent_chat`.
  - Added 5 MCP Resource Templates (`ListResourceTemplates`): `basecoat://skills/components/{id}`, `basecoat://skills/files/{path}`, `basecoat://skills/{id}`, `basecoat://design/{topic}`, and `basecoat://catalog/{name}` (`components`, `stacks`, `charts`, `rules`), plus fuzzy `suggestResourceUris` hints on unknown `basecoat://` URIs.
  - Preserved `MAX_DETAIL_BYTES = 1999` for `get_component_details`, macro, and semantic packets while introducing `DEFAULT_STAGE_MAX_BYTES = 24000` with structure-preserving JSON compaction (`toMCPJsonText`) for Stage 1-4 synthesis tools.
- **Strict Poka-Yoke Input Validation & Validator Rules**:
  - Enforced strict unrecognized-key rejection on `CallTool` inputs returning `isError: true` with `Unknown parameter "X" for <tool>. Did you mean "Y"? Valid parameters: ...`, while preserving documented parameter aliases and empty `{}` summary calls.
  - Added `legacy-compat-class` and `surface-double-framing` diagnostics plus Basecoat 1.4.5 JS module recognition and `deferMutations()` / `initAll({ force: true })` guidance in design and validator layers.
- **20+ Deterministic FSM Recipes**:
  - Expanded `src/semantics/fixtures.ts` and `src/semantics/semantics.snapshot.json` to 20+ FSM recipes covering `dialog`, `alert-dialog`, `drawer`, `sheet`, `navigation`, `collapsible-navigation`, `auth-flow`, `tabs`, `dropdown-menu`, `popover`, `select`, `combobox`, `command`, `toast`, `accordion`, `slider`, `carousel`, `context-menu`, `menubar`, `navigation-menu`, `resizable`, and `input-otp`.
- **Packaging, Dependencies, Rules & Release Integrity**:
  - Upgraded `@modelcontextprotocol/sdk` to `1.32.2` and `zod` to `4.6.7`, added `package.json` `exports`, enforced `chmod 0o755` on `dist/server/stdio.js` during `npm run build`, and included `.claude/rules/basecoat.md` in `package.json` `files`.
  - Fixed `.claude/rules/basecoat.md` YAML frontmatter globs and Basecoat 1.4.5 `data-variant` examples, aligned `.claude-plugin/plugin.json` and `.cursor-plugin/plugin.json` to valid rule/skill paths, added `tests/no-network.test.ts` and `docs/RUNBOOK-OPS.md`, and upgraded `scripts/release-check.ts` and `scripts/verify-catalog-counts.mjs` for v1.9.0 parity.

## 1.8.0 - 2026-10-14

- **Poka-Yoke Schema Hardening & Dual Tool Aliasing**:
  - Implemented parameter tolerance across all tools: `id`, `componentId`, and `name` are resolved interchangeably.
  - Made `environment` strictly optional across all tools, defaulting to `html` (supporting `html`, `astro`, `react`, `vue`, and `svelte`).
  - Allowed empty object `{}` calls on all list/summary tools (`get_design_rules`, `get_component_details`, `list_blocks`, `list_charts`, `get_component_syntax`, `enforce_rules`, `compose_stack`), returning top-level catalog indexes instead of throwing `-32602`.
  - Registered dual symmetrical aliases: `list_charts` <-> `basecoat_list_charts`, `get_chart_blueprint` <-> `basecoat_get_chart_blueprint`, `get_page_architect` <-> `basecoat_page_architect`, `enforce_rules` <-> `basecoat_rules_enforcer`, `get_creative_direction` <-> `basecoat_creative_director`, `get_component_syntax` <-> `basecoat_component_syntax`, `inspect_quality` <-> `basecoat_quality_inspector`, `compose_stack` <-> `basecoat_compose_stack`, `setup_config` <-> `basecoat_setup_config`, `get_design_rules`, `list_blocks`.
- **Zero-Dependency SVG Chart Engine (`get_chart_blueprint`)**:
  - Native SVG Bezier engine enabled by default (`engine: 'svg'`) producing smooth dual cubic Bezier curves (`M... C...`) with `<linearGradient id="fillDesktop">` and `<linearGradient id="fillMobile">`.
  - Responsive container with dynamic `ResizeObserver` script preventing wide-viewport distortion.
  - Linear grid lines (`stroke-border/50`), X-axis month labels, tabular-nums numeric scale, crosshair hover tracking (`stroke-muted-foreground stroke-dashed`), and screen-reader accessible hidden fallback table (`<table class="sr-only">`).
  - Legacy `engine: 'apexcharts'` preserved for backward compatibility.
- **Field & FieldGroup Primitive Architecture**:
  - Added canonical `field` and `field-group` primitives into `src/registry/components.json` and new `src/data/catalog/components-catalog.json` (62 total curated components).
  - Semantic anatomy: FieldGroup -> FieldSet -> FieldLegend -> Field -> FieldLabel -> Control -> FieldDescription -> FieldError.
  - Supported orientations: `vertical`, `horizontal` (2-column settings), and `inline` (checkbox/switch/radio), with dual-invalid contract (`data-invalid="true"` + `aria-invalid="true"`).
  - Extracted and expanded technical rules to 33 rules in `src/data/catalog/implementation-rules.json` with AST linter enforcement (`FRM-02`, `FRM-03`, `FRM-04`).
- **Sidebar 01-16 Suite & Stack Composer**:
  - 1:1 structural parity with shadcn new-york-v4 `dashboard-01` (`max-w-7xl`, `lg:grid-cols-7`, `area-interactive` overview chart, and recent sales feed).
  - Full semantic landmark audit on all 16 navigation layouts (`sidebar-01..16` in `src/macros/authoring/blocks/` and shell stacks).
  - Enhanced `compose_stack` supporting modular content stacks (`kpi-4-col`, `area-chart-overview`, `data-table-full-crud`, `recent-sales-feed`, `detail-drawer`) as both slot records and auto-mapped arrays.
- **MCP Resources & Skill Vault Sync**:
  - Exposing `basecoat://skills/core`, `basecoat://skills/dashboard`, `basecoat://skills/charts`, and dynamic paths `basecoat://skills/files/*`.
  - Added `field-group.md` and updated `field.md`.
  - Mirrored skill vault to `~/.cursor/skills/` and `~/.gemini/config/skills/` with permissions 644/755 and zero symlinks.
- **Verification & Testing**:
  - 293 automated tests across 26 test suites passing with zero failures.
  - 27 catalog integrity assertions verified via `npm run test:integrity`.

## 1.7.1 - 2026-10-14

- **Shadcn v4 Chart Ingestion Engine (`scripts/ingest-shadcn-charts.mjs`)**:
  - Ingested 56 theme-aware chart blueprints across 7 categories (`area`, `bar`, `line`, `pie`, `radar`, `radial`, `tooltip`) directly into `src/data/catalog/charts-catalog.json`.
  - Every blueprint enforces a responsive layout footprint (`w-full aspect-[4/3] md:aspect-[16/9] lg:aspect-[2/1] min-h-[240px]`), glassmorphic tooltip styling (`bg-background/95 backdrop-blur-sm border border-border shadow-md rounded-lg p-2 text-xs` with `data-chart-tooltip`), and an accessible `<table class="sr-only">` fallback with complete tabular data rows.
  - Multi-framework mount templates for all 5 frameworks (`vanilla`, `astro`, `react`, `vue`, `svelte`) with pure Basecoat CSS tokens (`var(--chart-1)` through `var(--chart-5)`).
- **Enhanced Chart Tooling Layer (`basecoat_list_charts` & `basecoat_get_chart_blueprint`)**:
  - `src/tools/list-charts.ts`: Added multi-term search filtering via `search` and `query` parameters, returning `layoutFootprint`, `requiredTokens`, `cssTokens`, and category tags.
  - `src/tools/get-chart-blueprint.ts`: Added `chartId` parameter support (with `id` fallback defaulting to `area-default`), custom `themeTokens` CSS variable replacement across HTML, mount code, and options, and unified return payload.
  - Re-exported both tools from `src/tools/charts.ts` for backward compatibility.
  - Added skill resource URI registration aliases (`basecoat://skills/files/charts/*` alongside `basecoat://skills/files/basecoat-charts/*`) in `src/server/index.ts`.
- **Macro Blocks Upgrade & Dashboard-01 Chart Integration**:
  - Upgraded `src/macros/authoring/blocks/dashboard-01.json` with dedicated slots (`topbar`, `kpi`, `chart`, `recent-sales`, `table`), responsive grid column spans (`lg:col-span-4` and `lg:col-span-3`), approved optical rhythm spacing utilities, strictly bounded Emmet fragment (1174 chars, `<= 1200`), and bound `data-chart-id="area-interactive"`.
  - Upgraded `src/macros/authoring/blocks/svg-area-chart.json` with `chart-container`, `role="img"`, and `data-chart-id="area-interactive"`.
  - Upgraded `src/macros/authoring/recipes/workspace-dashboard.json` referencing `chart-id: area-interactive`.
  - Recompiled snapshot `src/macros/registry.snapshot.json` with verified SHA256 integrity.
- **Skill Vault & Cross-Editor Mirroring**:
  - Updated `skills/basecoat-charts/SKILL.md` and audit checklist with v4 chart blueprint specifications, responsive layout footprint, accessibility table fallbacks, and multi-framework mounts.
  - Synchronized skills vault generation script `scripts/build-skills-vault.mjs`.
  - Mirrored skill vault to `~/.cursor/skills/basecoat-charts/` and `~/.gemini/config/skills/basecoat-charts/`.
- **Verification & Test Harness**:
  - Updated `scripts/verify-catalog-counts.mjs` with 23 assertions validating layout footprints, container classes, glassmorphic tooltips, and screen-reader tables.
  - Expanded `tests/charts.test.ts` to test all 56 charts, search filtering, chartId aliases, theme token overrides, and dashboard-01 embedded chart resolution.
- **Comprehensive 22-Tool Offline Protocol**:
  - Expanded the MCP protocol surface to 22 offline tools:
    - `basecoat_setup_config`: Automated configuration and boilerplate generator for 6 framework targets (`astro`, `vanilla`, `nextjs`, `sveltekit`, `vite`, `htmx`), 8 style packs (`vega`..`rhea`), OKLCH theme variables, and no-flash dark mode scripts.
    - `basecoat_page_architect`: Scaffolds full layouts across 5 dashboard page archetypes with container contracts and slot topology.
    - `basecoat_compose_stack`: Composes 41 pre-built component stacks across 7 categories into canonical shells (`sidebar-01`..`16`, `topbar-shell`, `inset-shell`, `split-shell`) with slot hydration.
    - `basecoat_rules_enforcer`: Enforces technical constraints across Tailwind CSS v4, FSM state contracts, and accessibility rules (`MET-01`, `TBL-01`, `FRM-01`, `NAV-01`, `TW4-01`, `TOK-01`, `FSM-01`, `SEM-01`).
    - `basecoat_creative_director`: Surfaces Kanso minimalism, 4px/8px optical rhythm grid, typography ladders, density profiles, and contrast pairings.
    - `basecoat_component_syntax`: Delivers copy-pasteable component markup with FSM state variants and inline SVG action icons.
    - `basecoat_list_charts` & `basecoat_get_chart_blueprint`: 56 theme-aware chart blueprints across 7 categories (`area`, `bar`, `line`, `pie`, `radar`, `radial`, `tooltip`) with pure Basecoat CSS tokens (`var(--chart-1)`..`var(--chart-5)`) and 5 framework mounts (`vanilla`, `astro`, `react`, `vue`, `svelte`).
    - `basecoat_quality_inspector`: Audits HTML/Astro markup with score (0-100), letter grade (A-F), syntax violations, accessibility omissions, and auto-fix suggestions.
    - Component tools: `search_components`, `get_component_details`, `get_component_html`, `validate_composition`, `validate_markup`.
    - Macro tools: `search_macro_blocks`, `get_macro_block`, `begin_design`, `get_design_context`, `apply_design_patch`, `validate_design`.
    - Semantic tools: `get_rhythm_rules`, `get_fsm_recipe`.
- **Complete MCP Resource Endpoints (8 Resources)**:
  - Added 3-pillar Skill Vault endpoints: `basecoat://skills/core`, `basecoat://skills/dashboard`, `basecoat://skills/charts`, and `basecoat://skills/files/*` dynamic file lookup.
  - Core architectural endpoints: `basecoat://design/rhythm`, `basecoat://design/theming`, `basecoat://integration/frameworks`, and `basecoat://project/context`.
- **Authoritative Catalog Expansion**:
  - **61 Curated Components**: All 57 `shadcn/ui` new-york-v4 primitives + Basecoat extensions with verified HTML/Astro templates, zero React runtime dependencies, and FSM state contracts.
  - **84 Macro Blocks & Aliases**: Full library covering canonical sidebars (`sidebar-01..16`), dashboards (`dashboard-01..07`), auth (`login-01..05`, `signup-01..05`, `otp-01..05`), and core application blocks (`mail`, `tasks`, `forms`, `products`, `analytics`, `billing`, `settings`).
  - **11 Page Recipes**: End-to-end multi-page layout graphs (`workspace-dashboard`, `ecommerce-overview`, `analytics-workspace`, `workspace-settings`, `workspace-detail`, `tasks-table-workspace`, `mail-workspace`, `auth-flow`, `auth-split-flow`, `data-records`, `marketing-pricing`).
  - **41 Composable Component Stacks**: Composable stacks across 7 categories (`shell-stacks`, `header-stacks`, `kpi-stacks`, `chart-stacks`, `table-stacks`, `overlay-stacks`, `form-stacks`) with slot hydration into canonical shells.
  - **56 Theme-Aware Chart Blueprints**: Visualizations across 7 categories mapped to CSS tokens (`var(--chart-1)`..`var(--chart-5)`) with mounts for 5 frameworks.
  - **95 Markdown Files across the 3-Pillar Skill Vault**: Distributed across `skills/basecoat` (core foundations and 57 component guides), `skills/basecoat-dashboard` (dashboard architecture, block patterns, and audit checklist), and `skills/basecoat-charts` (ApexCharts blueprints and token mapping).
- **Dashboard Intelligence Ingestion & 5 Core Scaffolds (`basecoat_page_architect`)**:
  - Full coverage of 5 key dashboard page archetypes with responsive container grids, explicit slot topology, and density profiles (`compact`, `comfortable`):
    - **Executive Dashboard** (`workspace-dashboard`, `executive-dashboard`) - KPI metric cards, revenue chart, and recent activity.
    - **E-commerce Overview** (`ecommerce-overview`) - Sales metrics, revenue analytics, top products card, and order summary.
    - **Analytics Workspace** (`analytics-workspace`) - Filter toolbar, time-series chart, and cohort analysis breakdown.
    - **Data Table Detail** (`workspace-detail`, `data-table-detail`) - Paginated data table with search/filters and slide-over inspection drawer.
    - **Settings Split-Screen** (`workspace-settings`, `settings-split-screen`) - Two-column responsive layout with vertical section navigation and form controls.
- **Dashboard Audit Rules & Precision Enforcement (`validate.ts` & `basecoat_rules_enforcer`)**:
  - Added `table-overflow-wrapper`: Data `<table>` requires an `overflow-x-auto` wrapper to prevent horizontal mobile viewport blowout.
  - Added `kpi-metric-tabular-nums`: Large KPI numerals (`text-2xl`..`text-5xl`) require `tabular-nums` for digit vertical alignment.
  - Added `table-numeric-alignment`: Numeric table cells with `tabular-nums` require right-alignment (`text-right` or `text-end`).
  - Added `a11y-focus-ring`: Flags `outline-none` on interactive elements unless accompanied by a visible focus ring (`focus-visible:ring-2 focus-visible:ring-ring`).
  - Added `MET-01`, `TBL-01`, `FRM-01`, and `NAV-01` rules to `basecoat_rules_enforcer` for inline code checking.
- **Composite Component Patterns & Full FSM State Variants (`basecoat_component_syntax`)**:
  - Added composite patterns for `metric-card` (KPI card with tabular-nums and trend badge), `data-table` (sticky header table in `overflow-x-auto` with right-aligned numeric cells), and `sidebar-shell` (sticky desktop navigation with responsive flyout below `md`).
  - Supported all FSM lifecycle states: `default`, `active`, `loading`, `disabled`, `open`, `closed`, and compound `open/closed`.
- **Ingestion of Translated shadcn/ui v4 Blocks & Multi-Block Recipes**:
  - Compiled and registered 84 block blueprints: `sidebar-01` through `sidebar-16`, `dashboard-01` through `dashboard-07`, `login-01` through `login-05`, `signup-01` through `signup-05`, `otp-01` through `otp-05`, `metrics-summary`, `data-table-rich`, `form-field-group`, `svg-area-chart`, `sidebar-dashboard-shell`, `authentication`, `forms`, `tasks`, `mail`, `products`, `analytics`, `billing`, `settings`.
  - Compiled and registered 11 multi-block recipes: `workspace-dashboard`, `ecommerce-overview`, `analytics-workspace`, `workspace-settings`, `workspace-detail`, `tasks-table-workspace`, `mail-workspace`, `auth-flow`, `auth-split-flow`, `data-records`, and `marketing-pricing`.
- **WCAG 2.1 & APCA Contrast & Accessibility Heuristics (`validate.ts` & `basecoat_quality_inspector`)**:
  - Added `color-contrast-wcag` rule evaluating WCAG 2.1 relative luminance contrast ratios and APCA ($L_c$) thresholds across semantic surface/text token pairings (`bg-primary`, `bg-card`, `bg-muted`, `bg-destructive`, `bg-background`), flagging low-contrast pairings and suggesting canonical foreground tokens (`text-primary-foreground`, etc.).
  - Added `a11y-dialog-focus-trap` heuristic checking that modal `<dialog>` / `role="dialog"` containers include `aria-modal="true"` (when non-native) and at least one focusable exit/action control.
  - Added `a11y-aria-controls-binding` heuristic verifying that interactive triggers with `aria-expanded` bind a valid `aria-controls` target ID or reside within a managed Basecoat disclosure container.
  - Added `arbitrary-dimension` rule rejecting arbitrary bracket sizing utilities (`w-[327px]`, `h-[412px]`) in favor of the 4px/8px optical rhythm scale.
- **Intent-Driven Tooling Layer Upgrades**:
  - `get_component_html`: Registered dedicated component markup endpoint returning the HTML template and dependencies for any Basecoat component (`environment` defaulting to `html`).
  - `basecoat_page_architect`: Added block resolution fallback when `intent` or `recipe` refers to a macro block (`resolveBlockByQuery`), returning `scaffoldHtml` and `containerContract` with progressive detail budget compliance.
  - `basecoat_rules_enforcer`: Added optional `code` parameter to inspect markup snippets inline against `TW4-01` (deprecated directives/utilities), `TOK-01` (arbitrary sizing/hex colors), `FSM-01` (missing FSM `data-state`), and `SEM-01` (div soup/redundant wrappers), returning compact `violations` and `valid` status.
  - `basecoat_creative_director`: Formalized the 4px/8px mathematical optical rhythm grid, complete typography hierarchy (`h1`..`h3`, body, data/meta, caption, `tabular-nums`), and explicit border-contrast ratios.
  - `basecoat_component_syntax`: Added `'open/closed'` compound state variant normalizing interactive open FSM attributes (`data-state="open"`) and returning `toggleStates: ['open', 'closed']`. Synchronized child `<dialog>`/`<details>` `open` attributes and `aria-expanded` trigger states when requesting `open` or `closed` state variants.
  - `basecoat_quality_inspector` & `validate.ts`: Unified Tailwind v3 (`tailwind-v3-directive`, `tailwind-v3-deprecated`), FSM contracts, and landmark div checks directly inside `validateComposition`, eliminating duplicate AST traversals and surfacing structured `ariaOmissions` alongside `accessibilityOmissions`.
- **Clean Generation Rules & Multi-Platform Plugin Manifests**:
  - Updated `templates/cursor/basecoat-designer.mdc` and `.cursor/rules/basecoat.mdc` with strict Clean Generation Standards (no redundant explanatory prose, no duplicate wrapper containers, deterministic Tailwind class ordering).
  - Added `.cursor-plugin/plugin.json` and `.claude-plugin/plugin.json` supporting stdio MCP transport across Cursor, Claude Desktop, and Claude Code.
- **Validator Precision**:
  - Restored and properly scoped `oversized-header` to `<header>`, `.page-header`, `data-role="header"`, and `role="banner"`.
  - Refined `card-double-border` to ignore `subcard` variants and `border-0`/`border-none` resets, flagging only true border utility collisions on `.card`.
  - Expanded allowed sidebar layout offsets to `60`, `64`, and `72` (`15rem`, `16rem`, `18rem`).
  - Mapped `.slider` class to the `range` JS module check.
  - Added `theme-meta-color-scheme` validator check to warn against `<meta name="color-scheme" content="light dark">` leaking dark OS controls into class-based dark mode setups.
- **Quality Inspector & Primitives**:
  - Registered `sidebar` (`expanded`, recipe `navigation`) in `INTERACTIVE_PRIMITIVES`.
  - Scoped `semantic-div-nesting` to documents or layouts (`<html>`, `<body>`, or `>= 10` elements with `>= 6` divs), eliminating false positives on small leaf component snippets.
- **Component ID & Search Ergonomics**:
  - Expanded `ID_ALIASES` in `component-id.ts` to resolve common agent queries (`sheet` -> `drawer`, `modal` -> `dialog`, `dropdown`/`menu` -> `dropdown-menu`, `range` -> `slider`, `nav`/`navigation` -> `sidebar`, `check` -> `checkbox`, `radio` -> `radio-group`, `toggle` -> `theme-switcher`).
  - Expanded search synonyms in `search.ts` (`sheet`, `dropdown`, `menu`, `nav`, `navigation`, `range`, `toggle`, `check`, `radio`, `pill`, `chip`, `popup`, `flyout`, `palette`, `notification`, `banner`, `spinner`, `loading`, `kpi`, `metric`).
- **Semantics & FSM Aliases**:
  - Added `FSM_RECIPE_ALIASES` in `handleGetFsmRecipe` to gracefully resolve `sidebar` (`navigation`), `modal`/`drawer`/`sheet` (`dialog`), `dropdown`/`accordion`/`select`/`popover` (`collapsible-navigation`), and `auth`/`login` (`auth-flow`).
- **Dark Mode Native Select & Inline Action Icons**:
  - Added native `<select>` and `<option>` dark mode CSS rules (`color-scheme: dark`) to `basecoat://design/theming` and `TOK-01` in `basecoat_rules_enforcer`.
  - Added optional `icon` parameter to `basecoat_component_syntax` (`plus`, `edit`, `trash`, `search`, `chevron-down`, `check`, `external-link`) delivering verified inline SVG icon snippets while strictly bounding responses within `MAX_DETAIL_BYTES` (`<= 1999` bytes).
- **Test Harness Portability**:
  - Replaced repo-relative `../tmp/` scratch directories in tests with `os.tmpdir()` (`mkdtempSync`), ensuring tests run reliably across read-only or containerized mounts.

## 1.7.0 - 2026-10-07

- **4-Stage Intent-Driven Tooling Layer**: Added 5 high-level, bounded (`<= 1999` UTF-8 bytes) MCP tools atop the offline registries while keeping all 11 existing tools backward-compatible:
  - `basecoat_page_architect`: Searches and retrieves complete layout scaffolds (`workspace-dashboard`, `auth-split-flow`, `workspace-detail`, `workspace-settings`, `data-records`, `auth-flow`, `marketing-pricing`) with explicit slot topology, container grid contracts, and leaf component IDs.
  - `basecoat_rules_enforcer`: Exposes an indexed technical rule set enforcing strict Tailwind CSS v4 syntax (banning v3 `bg-opacity-*`, `flex-shrink-*`, `@tailwind` directives), mandatory FSM `data-state` contracts, semantic CSS variable tokens (`--color-primary`, `--color-surface`), and semantic HTML5 landmarks.
  - `basecoat_creative_director`: Surfaces Kanso minimalism, typography ladders, optical spacing rhythm, visitor job density profiles, contrast rules, and Basecoat style packs (`vega`..`rhea`).
  - `basecoat_component_syntax`: Delivers copy-pasteable HTML/Astro component markup pre-bound with FSM state variants (`default`, `active`, `loading`, `disabled`, `open`, `closed`) and required JS imports.
  - `basecoat_quality_inspector`: Enhanced audit wrapper over `validate_composition` returning a `0-100` score, letter grade, categorized `syntaxViolations`, `accessibilityOmissions`, and `autoFixSuggestions`.
- **Agent Rules & Prompt Engineering**: Updated `templates/cursor/basecoat-designer.mdc` and added `.cursor/rules/basecoat.mdc` documenting the mandatory 4-step tool chaining workflow.
- **Deterministic Dashboard Generation**: Hardened the macro graph definitions (`dashboard-main`, `dashboard-workspace`, `workspace-dashboard.json`) for pixel-perfect Shadcn New York v4 `dashboard-01` parity.
- **Layout Neutrality**: Introduced `topbar-shell` and `topbar-nav` macros to support non-sidebar dashboard generation out-of-the-box.
- **Documentation & Agent Guidance**: Added `Macro-Driven Dashboard Generation` guide to `README.md` to instruct any connected LLM (Cursor, Claude, Windsurf) on utilizing `search_macro_blocks` for predictable, deterministic layouts.
- **Validator Enhancements**: Extended micro-spacing rhythm leniency (`isMicroChromeContext`) to apply equitably to both `<nav>` and `<header>` regions, removing legacy strictness that previously biased LLMs towards sidebars.
- **Rhythm Rules Leniency**: Synchronized `compiler.ts` and `validate.ts` rhythm assertions to allow the `8` (2rem) step, which is prevalent in modern Shadcn v4 padding and margins.
- **Card Styling Fix**: Resolved the `.card` double-border defect. Basecoat's Vega style pack natively styles `.card` with `ring-1 ring-foreground/10`. Eliminated explicit `border` classes to prevent stacking.
- **Icons & Assets Standards**: Enforced exclusive use of inline SVG (Phosphor/Lucide format with `size-4` / `size-6`, `currentColor`) and eliminated external React icon packages or emojis.
- **Dark Mode Flash Elimination**: Standardized on canonical Basecoat `themeMode` localStorage key with the inline head script to eliminate flash of unstyled theme, strictly prohibiting mixed `@media (prefers-color-scheme)` with `.dark` class strategies.


## 1.6.3 - 2026-10-05

- **Documentation & Registry Hygiene**: Removed broken/deprecated MCP Registry badge and external registry endpoint references from README and release runbooks, keeping clean authoritative npm and GitHub metadata.
- **Release Parity Evidence**: Added a local-only pre/post-release evidence routine that records package identity, capability, install, transport, ownership, approval, and external-surface verification state without performing network requests or publication.

## 1.6.2 - 2026-10-05

- **Authentic Theme Switcher SVGs**: Upgraded `theme-switcher` component markup in the registry from text placeholders ("L"/"D") to authentic Lucide Sun and Moon SVGs (`lucide-sun`, `lucide-moon`) with `size-8`, `size-4`, and `aria-hidden="true"`, strictly fitting within the MCP 1999-byte budget (1816 bytes) while matching upstream basecoatui.com.
- **Basecoat Style Packs (Presets)**: Documented all 8 official Basecoat style families (`Vega`, `Nova`, `Maia`, `Lyra`, `Mira`, `Luma`, `Sera`, `Rhea`) in `basecoat://design/theming` and `basecoat://integration/frameworks`. Added the Header Control Cluster pattern (Style Variant Select + Theme Switcher) for effortless site design and theme switching.
- **Cursor Designer Agent Update**: Updated `templates/cursor/basecoat-designer.mdc` to guide autonomous agents in selecting official style packs and placing paired header controls.
- **Test Coverage Expansion**: Added `tests/style-presets-and-composition.test.ts` covering style packs contracts, theme-switcher accessibility and byte bounds, full website compositions (headers, sidebar dashboard shells), and theme strategy conflict detection (200 tests passing).

## 1.6.1 - 2026-10-05

- **MCP Robustness**: Relaxed `get_macro_block` validation to allow `id` as an alias for `idOrRef` and default `section` to `manifest`, preventing agent errors when omitting parameters.
- **Design Contract**: Clarified in `basecoat://design/theming` that the system supports multiple shadcn/ui color palettes while keeping `neutral` as the default.

## 1.6.0 - 2026-10-05

- **Theming resource**: New `basecoat://design/theming` (token contract, class-based dark mode with one resolver via `window.basecoat.theme` / `themeMode`, no-flash head bootstrap, `--input` control borders, autofill reset, Latin Extended font check). Resolves common production pitfalls including dark-token leakage, duplicate theme resolvers, heavy control borders, and autofill tinting.
- **Validator**: `validate_composition` adds `theme-strategy-mixed` (media query + `.dark` class) and `theme-storage-key` (custom localStorage key diverging from `themeMode`) warnings.
- **Discoverability**: Server instructions now trigger on any basecoat-css / shadcn-look project and describe an existing-UI audit/restyle path, not only greenfield macro design.
- **Validator precision**: theme rules accept backtick quotes, ignore unrelated `localStorage` keys (e.g. sidebar state) and lookalike classes such as `.dark-mode`.
- **Agent template**: `templates/cursor/basecoat-designer.mdc` covers the audit/restyle path and theme rules.
- **Release hygiene**: 1.5.0 never reached npm or the MCP Registry (`server.json` stuck at 1.4.0 with a description over the registry's 100-character limit). Tests now read the version from `package.json`; release runbook fixed (broken markdown, missing `server.json`/MCP Registry steps, nonexistent `gh discussion` command).
- **Packaging**: the git-ignored local probe `tests/fixtures/offline-dashboard/` (incl. a 276 kB lockfile) no longer ships in the npm tarball (482 kB -> 412 kB); guarded by a package-contract test.
- **Repository**: README badges and `npx` quick start, `SECURITY.md`, issue/PR templates, `tmp/` ignored.

## 1.5.0 - 2026-10-04

- **Framework Flexibility**: Decoupled the MCP documentation and heuristics from Astro. Renamed `src/design/astro.ts` to `src/design/integration.ts` and replaced `basecoat://integration/astro` with a framework-agnostic `basecoat://integration/frameworks` endpoint (supporting Next.js, Express, HTML, Astro, etc.).
- **Strict UI Validation (Emojis & CDNs)**: Hardened `validate_composition` to explicitly reject emojis (`\p{Extended_Pictographic}`) and external CDN references for scripts or stylesheets, enforcing neutral UI and inline SVG usage (e.g. Phosphor Icons).
- **Template Safety**: Prevented syntax bugs in templates by wrapping client scripts in HTML comments, stopping raw `\n` pollution in `<head>` elements during generation.
- **New Macros**: Added `data-bulk-actions` (with responsive flex-wrap) and `product-detail-layout` to support complex dashboards and detail views.
- **Strict Palette Rules**: Updated design rhythm rules (`basecoat-designer.mdc`) to strictly forbid aggressive color choices in favor of a neutral zinc/slate palette, mimicking shadcn/ui.

## 1.4.0 - 2026-09-30

- Expanded macro block registry with 14 new and updated block blueprints covering core shadcn UI blocks in Basecoat UI (Astro & Tailwind CSS 4):
  - **Auth Blocks**: `auth-sign-in` (enhanced with GitHub/Google OAuth, divider, signup link, FSM binding), `auth-sign-up` (name, email, password, terms, OAuth), `auth-split-screen` (split-screen auth frame with left form slot and right branded hero media).
  - **Sidebar Variations**: `sidebar-inset-shell` (inset app shell with header and content canvas slots), `sidebar-collapsible-icon` (icon rail navigation with badge slots), `sidebar-mobile-flyout` (mobile drawer/flyout with backdrop and close trigger).
  - **Application & Workspace Blocks**: `settings-workspace` (profile/billing/notifications tabs and field cards), `detail-drawer-panel` (slide-over inspection drawer), `data-table-detail-layout` (data workspace hosting filters, table, pager, and slide-over detail drawer).
  - **Marketing & Content Blocks**: `pricing-tiers` (3-tier pricing table with Starter, Pro with badge, Enterprise), `newsletter-waitlist` (marketing waitlist/newsletter banner), `empty-state` (dashed border placeholder with CTA slot), `error-boundary` (404/500 error display with action buttons).
  - **Form Blocks**: `form-section` (multi-column form card with validation states, helper copy, grid layout, fieldsets).
- Added 4 new multi-page and multi-block macro recipes in `src/macros/authoring/recipes/`:
  - `auth-split-flow`: split-screen auth frame hosting `auth-sign-in` and `auth-sign-up`.
  - `workspace-settings`: inset app shell, sidebar navigation, header, and settings workspace tabs.
  - `workspace-detail`: data table layout with slide-over record inspection drawer.
  - `marketing-pricing`: pricing tiers with waitlist/newsletter banner.
  - Updated `auth-flow` with bidirectional routing between sign-in and sign-up.
- Expanded semantic FSM recipes in `src/semantics/fixtures.ts`:
  - Added `navigation` FSM recipe (`expanded`, `collapsed`, `mobile-open`, `mobile-closing`).
  - Added `auth-flow` FSM recipe (`idle`, `submitting`, `authenticated`, `error`, `recovery-requested`, `reset-required`).
  - Added `tabs` FSM recipe (`active`, `switching`, `inactive`).
  - Preserved `dialog` and `collapsible-navigation` recipes (5 recipes, 6 aliases).
- Enforced landmark composition invariants across all blocks: shells `main: 0, primaryHeading: 0`, headers `main: 0, primaryHeading: 1`, canvases `main: 1, primaryHeading: 0`.
- Enforced strict rhythm spacing steps (`0, 2, 4, 6, 12`, `auto`) and Emmet string length limit (`LIMITS.emmetMax = 1200`) across all blueprints.
- Resolved all 6 findings from the 2026-09-30 evaluation report:
  - **Budget & Pagination**: `search_macro_blocks` returns compact hit identifiers (`ref`, `id`, `role`, `family`) with search indexing retained across descriptions and tags, delivering 15+ results per page under the strict `MAX_DETAIL_BYTES = 1999` protocol budget. `pageRecords` gains an optional `maxBytes` budget override.
  - **Layout Rhythm Family**: Added the `layout` family to `DEFAULT_RHYTHM_PROFILE` in `src/semantics/fixtures.ts` (`container-max-w`, `container-prose-max-w`, `aspect-video-ratio`) and `layouts` alias in `src/semantics/tools.ts`, eliminating the `NOT_FOUND` error on `get_rhythm_rules({ profile: "default", family: "layout" })`.
  - **Recipe Alias Resolution**: `getBlock` now explicitly identifies recipe aliases and throws `EXPECTED_BLOCK_GOT_RECIPE` with complete recipe metadata, entryPage, and rootBlockId instead of generic `UNKNOWN_BLOCK`.
  - **Spacing Rhythm Deduplication & Compact Micro-Spacing**: Eliminated duplicate warnings for standard Tailwind spacing utilities (`gap-3`, `p-3`, `p-1`) when `semanticProfile` is active by consolidating off-scale violations into `semantic-hardcoded-spacing`. Enabled micro-spacing steps (`1`, `1.5`, `2.5`, `3`, `5`) in `densityProfile: "compact"` across both rhythm scale and semantic profile validation.
  - **Nested Cards Relaxation**: Downgraded `nested-cards` from fatal error (`valid: false`) to `warning` so complex dashboard panel layouts remain valid; added native allowance for nested subcards (`data-variant="subcard"`, `variant="subcard"`, `data-role="subcard"`, `card-compact`, `subcard`) without warnings.
  - **Semantic Token Available Noise**: Changed `semantic-token-available` issue severity from `warning` to `info` for approved utilities, preventing legal classes from obscuring real errors and ensuring `info` issues never displace errors/warnings at `ISSUE_CAP = 24`.
- Expanded test coverage across macro registry, semantics, composition validation, and end-to-end page context tests (181 tests passing).
- Updated Cursor rule `templates/cursor/basecoat-designer.mdc` and added design guide `docs/mcp-blocks-expansion.md`.

## 1.3.0 - 2026-09-30

- Documented offline dashboard MCP evaluation vs https://ui.shadcn.com/examples/dashboard in `docs/mcp-dashboard-eval.md`. Local disposable consumer probe lives at `tests/fixtures/offline-dashboard/` (gitignored; not for GitHub).
- Decision rejection messages now list allowed profile keys (`begin_design` / `set_decision`).
- `get_rhythm_rules` accepts singular family aliases `surface`->`surfaces` and `border`->`borders`.
- `get_macro_block` returns `EXPECTED_BLOCK_GOT_RECIPE` (with recipe id, steps, root block) instead of opaque `UNKNOWN_BLOCK` for recipe aliases such as `data-records`.
- Added `dashboard-workspace` canvas host (metrics / activity / records), four-KPI `dashboard-main` (`xl:grid-cols-4`), `dashboard-activity`, and updated `workspace-dashboard` recipe so KPIs + chart + table live in one design graph.
- Remapped `data-filters` off `gap-3`; compiler rejects macro Emmet spacing outside approved rhythm steps (`0/2/4/6/12`).
- Nested-cards stay banned; approved canvas markers (`data-role`/`data-macro=canvas`) allow cards in operate canvases.
- `validate_composition` gains `densityProfile: comfortable|compact` (compact adds `1/1.5/2.5/3/5`, suppresses micro-spacing noise in nav/badge/table cells), dedupes `semantic-token-available` by `approvedUtility`, and raises the shared UTF-8 input limit to **256 KiB**.
- `begin_design` / `get_design_context` receipts expose resolved `projectRoot`.
- Added macros + curated leaves: `sidebar-dashboard-shell`, `svg-area-chart` (no Chart.js), `segmented-toggle` (pill radiogroup). Documented sidebar FSM vs Basecoat `toggle()`/`aria-hidden`/`inert` in Astro integration guidance.
- Curated leaf count is **41** (includes MCP-only `svg-area-chart` / `segmented-toggle`; upstream inventory still 41 with `pagination`/`spinner` maintenance-only).

## 1.2.0 - 2026-09-30

- Added independent compiled semantic registry with rhythm profiles and FSM recipes under `src/semantics/`.
- Added two new read-only semantic tools: `get_rhythm_rules` for spacing, typography, surfaces, borders, and layout patterns; `get_fsm_recipe` for interaction states, events, transitions, guards, and actions.
- Enhanced `validate_composition` with bounded static-tree analysis, semantic rhythm validation, macro anchor checks, and FSM `data-state` diagnostics while preserving the existing API.
- Added optional project-local rhythm profile overrides at `<projectRoot>/.basecoat/rhythm.json` with effective content refs and cursor revisions, without mutating the packaged snapshot.
- Hardened macro subsystem with 21 additional tests covering cursor pagination, precedence, cross-process races, and immutable publication with directory `fsync`.
- Extended validation with bounded parser diagnostics, semantic ID and utility separation, bounded color matching, duplicate landmarks, and page-level structural ordering.
- Semantic tools use the same 1,999-byte bounded pagination as macro tools with content-addressed refs and deterministic cursors.
- Added canonical record, alias, and revision verification for the packaged semantic snapshot.
- Restored the `gap-12` major-section contract as `gap-rhythm-xl`.
- Hardened immutable publication ordering around directory fsync without reporting a failed mutation after its final link is visible.
- Fixed HTML diagnostics to retain exact opening positions and report inner elements implicitly closed by mismatched nesting.
- Bounded project rhythm overrides to 65,536 UTF-8 bytes and refuse final-path symlinks, non-regular files, and parent-directory symlink escape before reading.
- Preserve base rhythm mapping order when overrides replace matching IDs in place.
- Committed `begin_design` / `apply_design_patch` mutations always return a success acknowledgement; oversized optional payload such as validation reports is omitted with `truncated: true` instead of surfacing `PACKET_TOO_LARGE` after commit.
- Pinned macro registries verify content hashes via `validateRegistry` on load, not only schema and filename revision.
- Accelerated HTML line/column lookup with precomputed newline offsets after measured superlinear cost on large inputs with many tags.
- Expanded packed read-only offline package evidence to exercise semantic and macro calls and assert writes stay under the configured project root.
- Added a manual `benchmarks/runtime.bench.ts` harness (not part of `npm test`).
- Added `npm run check` for type-checking, both snapshot checks, tests, and branch whitespace validation.

## 1.1.0 - 2026-09-30

- Added six macro tools for curated block discovery, persistent project-scoped design sessions, context, atomic patches, and design validation.
- Added immutable registry snapshots, deterministic pagination, and bounded macro packets that fail closed when results exceed the response budget.
- Added an offline importer for reviewed local shadcn registry items with dependency and provenance checks.
- Documented the macro contracts and added registry, session, protocol, importer, and packet test coverage.

## 1.0.3 - 2026-09-27

- MCP server `version` now matches `package.json` (was hardcoded `1.0.0`).
- `validate_composition` accepts `html` as an alias for `code`; reports `errorsOmitted` / `issues-truncated` when errors are dropped at the 24-issue cap; allows common `item-*` anatomy hooks; accepts `data-variant="default"` on buttons; `valid` stays true when only warnings remain.
- `search_components` allows either `intent` or `query` alone; fixes `switch` vs `tabs` synonym collision; adds `theme-toggle` search alias for `theme-switcher`.
- `get_component_details` resolves `theme-toggle` to `theme-switcher` and adds a short did-you-mean hint for unknown ids.
- Stdio startup failures print the error message on stderr.
- Dependency: `@modelcontextprotocol/sdk` 1.30.1 (Zod unchanged at 4.3.6).

## 1.0.2 - 2026-09-25

- Publish runnable npm tarballs: `prepublishOnly` build, `bin`, and `dist/` in the package allowlist.

## 1.0.1 - 2026-09-24 (unpublished)

- Created the standalone source-first project with an explicit npm `files` allowlist.
- Removed the generated executable declaration and pack-time build hook so source archives do not include or generate `dist/`.
- Reworked public documentation for Astro, static HTML, exact runtime contracts, offline use, package boundaries, attribution, and AI-assisted development disclosure.
- Replaced named composition-method branding with neutral public wording while preserving the composition rules.
- Added focused contract assertions for exact curated and discovered counts, maintenance-only exclusions, and the slider controller dependency.
- **39** curated component templates in `index` and `details` (including `chart` and `slider`; slider JS module is `basecoat-css/range`).
- Rhythm resource sections: composition order, Component families, Measure, Visitor job, Structural clarity, Surface, plus spacing and typography guidance.
- `alert-dialog` template documents native `close()` with `returnValue`; application code must implement the confirmed action.
- `basecoat://project/context` reads host `DESIGN.md` with a 6,000 UTF-8 byte cap and newline or sentence boundary truncation.
- `get_component_details` fail-closed at 1,999 UTF-8 bytes for the complete JSON response; no sliced JSON.
- Sync resolves `basecoat-css` npm `gitHead`, refuses version downgrades, and does not auto-promote newly discovered upstream components into curated templates.
- Upstream discovered inventory records 41 components; `pagination` and `spinner` remain maintenance-only until curated.

- Verified `validateComposition` requires `basecoat-css/range` for `input[type="range"]`.

## 1.0.0 - 2026-09-23

- Established the standalone `@intellmedia/basecoat-ui-mcp` package.
- Added a deterministic offline JSON registry with separate search metadata and component details, verified against Basecoat 1.0.2.
- Added Button, Input, Dialog, Tabs and Table templates with explicit HTML/Astro dependencies and composition rules.
- Reduced the protocol surface to three progressive-disclosure tools and three focused resources.
- Added composition rhythm, production Astro/Tailwind 4 integration and bounded host-project `DESIGN.md` reading.
- Added lexical composition validation, migration feedback and explicit static-analysis limits.
- Replaced string truncation with complete response validation below 2,000 UTF-8 bytes.
- Added explicit upstream sync, provenance hashes, immutable revisions, atomic updates and drift checks.
