# Basecoat UI Registry Architecture & Offline Integrity

The Basecoat MCP registry is an immutable, content-addressed catalog of components and macro layout blocks designed for deterministic, zero-network code generation.

## Schema Version & Standards

- **Pinned Upstream Version**: Basecoat `1.4.5` (commit `21df3387d96586bbc63d4329f619ad44ce6f3489`)
- **Component Registry**: `src/registry/components.json` (71 curated components: 66 upstream Basecoat 1.4.5 primitives + 5 MCP-authored leaves `field-group`, `form`, `segmented-toggle`, `sonner`, `svg-area-chart`)
- **Components Catalog**: `src/data/catalog/components-catalog.json` (71 full entries with orientations, states, dependencies, templates, and rules)
- **Macro Registry**: `src/macros/registry.snapshot.json` (storing layout blocks, slot targets, and compositional recipes)
- **Semantics Registry**: `src/semantics/data/semantics.snapshot.json` (storing 20+ FSM recipes, state charts, and rhythm profiles)

## Deterministic Compilation & Hash Verification

Every upstream component doc, macro block, and recipe has a content-addressed SHA-256 hash. When a design session begins via `begin_design`, the server verifies the integrity of the registry against pinned snapshots. Every `get_component_details` and `basecoat_component_syntax` response is strictly bounded to `<= 1999` UTF-8 bytes across all 5 environments (`html`, `astro`, `react`, `vue`, `svelte`).

## Key Registry Entities

- **Primitives**: All 71 Basecoat UI components including AI/agent chat primitives (`attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, `trace`).
- **Blocks**: Self-contained UI layout slices (e.g. `sidebar-01`, `dashboard-01`, `metrics-summary`).
- **Slots**: Explicit insertion points (e.g. `#sidebar-nav`, `#main-content`, `#header-actions`) allowing nested leaf composition without layout drift.
- **Recipes**: High-level page compositions combining a shell, navigation, header, and content sections.
