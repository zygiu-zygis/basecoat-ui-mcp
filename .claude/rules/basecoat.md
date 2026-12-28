---
description: Mandatory 4-Stage Intent-Driven Basecoat UI MCP workflow for layout architecture, rules enforcement, Kanso design direction, FSM component syntax, dashboard generation, and quality inspection (Basecoat 1.5.2, 71 components).
paths:
  - "**/*.{html,astro,jsx,tsx,vue,svelte,php,js,ts}"
---

# Basecoat UI MCP - 4-Stage Intent-Driven Workflow

Always execute the 4-stage MCP toolchain before hand-writing Basecoat markup or grepping `node_modules/basecoat-css`:

1. **Step 1: Consult `basecoat_setup_config` & `basecoat_page_architect` for Setup & Layout Structure**
   Generate framework setup (`astro`, `vanilla`, `nextjs`, `sveltekit`, `vite`, `htmx`, `php`, `wordpress`) and retrieve the target scaffold (`workspace-dashboard`, `auth-split-flow`, `workspace-detail`, `workspace-settings`, `data-records`, `auth-flow`, `marketing-pricing`) or macro block with explicit slot topology, container grid contracts, semantic HTML skeleton, and leaf component IDs.
2. **Step 2: Verify Guidelines via `basecoat_rules_enforcer` & `basecoat_creative_director`**
   - `basecoat_rules_enforcer`: Enforce strict Tailwind CSS v4 syntax (no `bg-opacity-*`, `flex-shrink-*`, `@tailwind` directives, or arbitrary dimensions like `w-[327px]`), FSM `data-state` / `data-fsm-*` bindings, Basecoat 1.5.2 attributes (`class="btn" data-variant="default"` instead of pre-1.0 `btn-primary`), semantic CSS variables (`--color-primary` / `--primary`, `--color-surface` / `--background`), and semantic HTML landmarks (`<header>`, `<main>`, `<nav>`, `<aside>`, `<footer>`).
   - `basecoat_creative_director`: Apply Kanso minimalism, 4px/8px optical rhythm (`gap-2`, `gap-4`, `gap-6`, `gap-12`), typography ladders (`text-3xl` -> `text-xl` -> `text-lg` -> `text-base` -> `text-sm text-muted-foreground` -> `text-xs`), border-contrast ratios, and 1px card ring rules (never add `border` to `.card`). `topic: "all"` is a digest of typography, whitespace, hierarchy, elevation, and the style pack: request every other topic (`anti-slop`, `composition`, `motion`, ...) by name.
3. **Step 3: Retrieve Exact FSM Markup using `basecoat_compose_stack`, `basecoat_component_syntax`, & Chart Tools**
   Request state-bound markup (`default`, `active`, `loading`, `disabled`, `open`, `closed`, `open/closed`) across all 71 Basecoat 1.5.2 components (including `attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, `trace`, plus native `<dialog class="sheet">` and `<dialog class="alert-dialog">`), compose component stacks, and fetch SVG/ApexCharts blueprints via `basecoat_list_charts` and `basecoat_get_chart_blueprint`.
4. **Step 4: Audit Final Code via `basecoat_quality_inspector` / `validate_composition`**
   Validate the complete HTML/Astro/PHP composition (or Antigravity `scratch/*.html` `filePaths`) to verify a `0-100` score (`grade: "A"`, `valid: true`), `syntaxViolations`, `ariaOmissions`, WCAG 2.1 / APCA contrast pairings, keyboard focus traps, `aria-expanded`/`aria-controls` bindings, and Modern Web Platform guards (`:user-invalid`, IME `!event.isComposing`, unnested `<form>`, plain `<summary>`, native `<dialog closedby="any">` without `role="dialog"`/`aria-modal`), applying all returned `autoFixSuggestions`. For rendered CMS/SSR live-page audits (WordPress/Drupal/Shopify), pass `scope: "main"`, `cms: true`, and optional `allowedOrigins` so host core/plugin embeds and same-origin site assets do not cause false positives.

---

## Basecoat 1.5.2 Contract & Runtime Lifecycle

- **Buttons, Variants & Control Heights**: Always use `class="btn"` with `data-variant="default|secondary|destructive|outline|ghost|link"` and `data-size="xs|sm|default|lg|icon|icon-xs|icon-sm|icon-lg"`. Note Mira `.btn` heights (`xs=20px`, `sm=24px`, `default=28px`, `lg=32px`; `form-bar` height utility `h-9=36px`) vs Vega (`sm=32px`, `default=36px`, `lg=40px`) and match sibling `<input>`/`<select>` heights in flex/grid bars. Legacy pre-1.0 classes such as `btn-primary` or `btn-xs` are forbidden.
- **Overlays & Drawers**: Use native `<dialog class="dialog">`, `<dialog class="alert-dialog">`, and `<dialog class="sheet">` (imported from `basecoat-css/drawer`).
- **Controller Lifecycle & Granular CSS**: Import only needed granular CSS/JS modules (`basecoat_setup_config` with `components: [...]` keeps Astro inline CSS `< 85 KB`; never combine `@import "basecoat-css"` with `@import "basecoat-css/<pack>"` or import `basecoat-css/all`). Use `window.basecoat.deferMutations()` during batched DOM updates and `window.basecoat.initAll({ force: true })` after dynamic hydration or View Transitions.
- **Public & Editorial Portals + JS Binder Parity**: Keep open hairline rows (`border-t border-border`, single separator) for dense `64rem` SaaS operational lists, while `48rem` editorial reading portals (`visitorJob: "read"`) use grouped day/topic `.card` containers with clear scan anchors (`8px`-aligned column offsets such as `pl-20` allowed) and `400-500` display weight; never pair `.card` with `max-w-prose`, `.fieldset` with `items-center` without `flex-row`, `.field > [role="group"].flex-wrap` without `flex-row`, or equal `--secondary` and `--card` tokens; use authentic `.hover-card > [data-popover]` and `.calendar` contracts and let `basecoat_setup_config` include `popover.css`/`dialog.css` co-dependencies automatically (no nonexistent `alert-dialog.css`/`spinner.css`); add `min-w-0` on grid `<li>` items and `-webkit-appearance: none` on custom `<select>`; keep `hidden flex flex-col` (with `flex`) on flex panels whose visibility is toggled via `hidden`; size wrapped `gap-2` `.touch-target-44` chips to `h-8` (`32px`) so `44px` hit overhang stays `< 8px`; use `h-9` (`36px`) explicitly on Mira buttons next to `h-9` inputs/selects; put stretched-link titles directly inside `<a class="after:absolute after:inset-0 focus-ring">`, use `event.composedPath()` on re-rendering popover outside-click handlers, avoid `<select onchange="this.form.submit()">` and `<label title="...">` field hints, and use `.focus-ring-inset` inside overflow strips; when an Astro component shares classes with a client `.js`/`.ts` binder or `ui-classes.ts`, update both consistently (`-m*-px` border overlap allowed).
- **Prompts & Resource Templates**: MCP clients can invoke `build_page`, `audit_markup`, and `build_agent_chat` prompts, and read `basecoat://skills/components/{id}` or `basecoat://catalog/{components,stacks,charts,rules,pages,principles}`.

---

## Dashboard-Specific Generation Rules

### 1. Strict KPI Hierarchy
- **Typography Scale**: Core KPI value MUST be visually dominant: `text-2xl` or `text-3xl` (or `text-4xl`) with `font-semibold tabular-nums tracking-tight`. Secondary label uses `<p class="text-sm font-medium text-muted-foreground">`. Helper context uses `<p class="text-xs text-muted-foreground">`.
- **Trend Delta Indicators**: Show the sign (`+` or `-`) so that color (`text-emerald-600` / `text-rose-600`) is never the only cue. When an inline SVG arrow replaces the sign, add an accessible `<p class="sr-only">Increased by...</p>`.
- **Neutral Icon Wrapper**: Center card icons inside `size-10 rounded-lg bg-muted flex items-center justify-center text-muted-foreground`.
- **Micro-Chart Slot**: Sparklines must be constrained to `h-8` or `h-10` at the bottom of the card.
- **Card Ring Rule**: NEVER add `border` or `border-border` to `.card`. Basecoat `.card` provides its own subtle 1px ring and shadow elevation.

### 2. Table Scaffolding & Data Grids
- **Container Wrapping**: Wrap all tables in `<div class="overflow-x-auto rounded-md border border-border">`.
- **Sticky Headers**: Sticky header pins with `thead.sticky.top-0.z-10.border-b.border-border.bg-muted/50.backdrop-blur`.
- **Deterministic Alignment**: Numeric/currency columns MUST align right (`text-right tabular-nums`). Text columns align left (`text-left`).
- **Interactive Toolbars & Actions**: Precede tables with an integrated filter toolbar (search input, filter dropdowns, export action). Equip selectable tables with a bulk action bar.
- **Row Action Dropdowns**: Dropdown menus declare FSM `data-state="closed"` with trigger `aria-expanded="false"` and `aria-controls`.
- **Pagination**: Position standard-sized button controls beneath the table displaying current slice (e.g., "Showing 1 to 10 of 124 entries"). Use `data-size="sm"` rather than legacy `btn-xs`.

### 3. Responsive Container Wrapping & App Shell
- **Root Shell**: `h-screen w-full overflow-hidden flex bg-background text-foreground`.
- **Pinned Sidebar**: Desktop width strictly `w-64` (or `w-16` collapsed with tooltip mode), pinned at `md:sticky md:top-0 md:h-screen`.
- **Matched Header Heights**: Sidebar brand container and Topbar must strictly match heights (`h-12` or `h-14`) with seamless border alignment.
- **Independent Canvas Scroll**: The main content wrapper scrolls independently: `flex-1 flex flex-col min-w-0 overflow-y-auto`.
- **12-Column Responsive Grid**: Use `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 md:gap-6`. Never place a single full-width card on desktop; use asymmetrical spans (e.g., `lg:col-span-8` + `lg:col-span-4`).

### 4. Mandatory FSM `data-state` Contracts
- `dialog`: `<dialog class="dialog" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed">`
- `sheet`: `<dialog class="sheet" data-state="closed" data-fsm-recipe="sheet" data-fsm-state="closed">`
- `dropdown-menu`: `<div class="dropdown-menu" data-state="closed">` with trigger `aria-expanded="false"` and `aria-controls`
- `tabs`: `<div class="tabs" data-state="active" data-fsm-recipe="tabs" data-fsm-state="active">` with `role="tablist"` on its inner `<nav>` (or JS-free link navigation `<nav class="tabs"><a href="..." aria-current="page">...</a></nav>`, no `basecoat-css/tabs` import needed)
- `accordion`: `<section class="accordion" data-state="closed">` using `<details>` and `<summary>`
- `button` (submit): `<button type="submit" class="btn" data-variant="default" data-state="default">` transitioning to `data-state="loading"` with `disabled` attribute and inline SVG spinner
- `sidebar`: `<aside class="sidebar" data-component="sidebar" data-state="expanded|collapsed">`

---

## Clean Generation Directives (Zero Muda)

1. **No Decorative Symbols or Emojis**: Unicode emojis are FORBIDDEN. Use clean inline SVG icons (Lucide / Phosphor SVG paths).
2. **No Conversational Fluff**: Deliver clean, executable code directly. Eliminate conversational intros, pleasantries, or restating instructions.
3. **No Duplicate Wrapper Containers**: Never wrap semantic tags (`<header>`, `<main>`, `<nav>`, `<aside>`, `<section>`, `<footer>`) or `.card` components in redundant `<div>` containers.
4. **Deterministic Class Ordering**: Order all Tailwind CSS v4 utility classes deterministically on every element:
   `Basecoat Component (.card/.btn/.input)` -> `Layout (block/flex/grid/hidden)` -> `Positioning (relative/sticky/fixed)` -> `Alignment (items-center/justify-between/col-span)` -> `Sizing (w/h/size/max-w)` -> `Spacing (p/m/gap)` -> `Typography (text/font/tracking/leading/tabular-nums)` -> `Surface/Background (bg-*)` -> `Borders/Rings (border-*/ring-*)` -> `Effects (shadow/opacity/transition)` -> `Interactive Variants (hover:/focus-visible:/dark:)`.

---

## Tool Chaining Pattern

```json
[
  { "tool": "basecoat_page_architect", "arguments": { "recipe": "workspace-dashboard", "density": "compact" } },
  { "tool": "basecoat_rules_enforcer", "arguments": { "category": "all" } },
  { "tool": "basecoat_creative_director", "arguments": { "topic": "all", "visitorJob": "operate", "stylePack": "vega" } },
  { "tool": "basecoat_component_syntax", "arguments": { "component": "dialog", "state": "closed", "environment": "html" } },
  { "tool": "basecoat_quality_inspector", "arguments": { "code": "<header>...</header><main>...</main>", "densityProfile": "compact", "enforceFsm": true } }
]
```
