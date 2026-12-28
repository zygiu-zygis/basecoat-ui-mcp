# Basecoat UI Registry Architecture & Offline Integrity

The Basecoat MCP registry is an immutable, content-addressed catalog of components and macro layout blocks designed for deterministic, zero-network code generation.

## Schema Version & Standards

- **Pinned Upstream Version**: Basecoat `1.5.2` (commit `dcb9261d0909a5bb11d14caaf19b96c5088db31c`)
- **Component Registry**: `src/registry/components.json` (71 curated components: 66 upstream Basecoat 1.5.2 primitives + 5 MCP-authored leaves `field-group`, `form`, `segmented-toggle`, `sonner`, `svg-area-chart`)
- **Components Catalog**: `src/data/catalog/components-catalog.json` (71 full entries with orientations, states, dependencies, templates, and rules)
- **Macro Registry**: `src/macros/registry.snapshot.json` (storing layout blocks, slot targets, and compositional recipes)
- **Semantics Registry**: `src/semantics/semantics.snapshot.json` (storing 22 FSM recipes, state charts, and rhythm profiles)

## Deterministic Compilation & Hash Verification

Every upstream component doc, macro block, and recipe has a content-addressed SHA-256 hash. When a design session begins via `begin_design`, the server verifies the integrity of the registry against pinned snapshots. Single-component `get_component_details`, `get_component_html`, and `basecoat_component_syntax` responses are strictly bounded to `<= 1999` UTF-8 bytes across all 5 environments (`html`, `astro`, `react`, `vue`, `svelte`). Calling `get_component_details` or `get_component_html` with empty `{}` returns the 71-component summary index (~12.6 KB).

## Key Registry Entities

- **Primitives**: All 71 Basecoat UI components including AI/agent chat primitives (`attachment`, `bubble`, `code-block`, `direction`, `marker`, `message`, `message-scroller`, `questionnaire`, `trace`).
- **Blocks**: Self-contained UI layout slices (e.g. `sidebar-01`, `dashboard-01`, `metrics-summary`).
- **Slots**: Explicit insertion points (e.g. `#sidebar-nav`, `#main-content`, `#header-actions`) allowing nested leaf composition without layout drift.
- **Recipes**: High-level page compositions combining a shell, navigation, header, and content sections.
