// Author and maintainer: Žygimantas Jasiulionis / Intellmedia.
export const FRAMEWORK_INTEGRATION = `# Basecoat 1.4.5 + Modern Frameworks (Astro / Next.js / Express) + Tailwind CSS 4

This registry targets Basecoat 1.4.5. Basecoat is HTML, CSS, and small vanilla
JavaScript controllers; no frontend framework runtime or client hydration
directive is required. Install these dependencies in the consuming application,
not in this offline MCP server. Basecoat works seamlessly with Astro, Next.js,
Express/Nunjucks/Jinja templates, or pure HTML.

## Production: Vite/Tailwind 4 build

Install: npm install basecoat-css@1.4.5 tailwindcss@4 @tailwindcss/vite@4
Use your framework's supported Tailwind version. Tailwind 4 uses the Vite plugin;
do not add the old integrations if migrating to v4.

astro.config.mjs:
    import { defineConfig } from "astro/config";
    import tailwindcss from "@tailwindcss/vite";
    export default defineConfig({ vite: { plugins: [tailwindcss()] } });

src/styles/global.css, in this order:
    @import "tailwindcss";
    @import "basecoat-css/vega"; /* Or chosen style pack: nova, maia, lyra, mira, luma, sera, rhea */
    /* Optional prose/chat typography stylesheet: */
    /* @import "basecoat-css/typeset"; */
    /* Optional pre-1.0 migration compat (remove after migrating to data-variant): */
    /* @import "basecoat-css/compat"; */
    /* Optional project tokens and overrides after Basecoat: */
    @import "./theme.css";

Create theme.css or omit that last import. Basecoat must come after any stylesheet
that emits Tailwind preflight. Do not load another full Tailwind reset afterward.
Use a complete style bundle like "basecoat-css/vega" (or "basecoat-css/base" for headless); keep project tokens and overrides in theme.css.
Use "basecoat-css/typeset" (typeset.css) for rendered Markdown, articles, and streaming chat/message surfaces (--typeset-size, --typeset-leading, --typeset-flow).

Import global CSS in the shared Astro layout frontmatter:
    ---
    import "../styles/global.css";
    ---

Only load the browser controllers the page uses, in a plain Astro script:
    <script>
      import "basecoat-css/basecoat";
      import "basecoat-css/tabs";
    </script>

The runtime ("basecoat-css/basecoat") must precede individual controller imports.
Granular Basecoat 1.4.5 controller exports include:
accordion, carousel, code-block, combobox, command, context-menu, date-picker,
drawer (also drives .sheet), dropdown-menu, input-otp, menubar, navigation-menu,
popover, range, resizable, select, sidebar, and toast.
Do not import "basecoat-css/all"; load the runtime followed by only the granular
controllers the page uses.
Chart uses "basecoat-css/chart" with Chart.js supplied separately by the app.
For offline dashboards that cannot ship Chart.js, prefer the curated
"svg-area-chart" leaf and macro: declarative SVG with role="img", title/desc,
and no window.Chart requirement. Keep the existing chart leaf unchanged for
hosts that already initialize basecoat.chart().

## Server Templates (Nunjucks & Jinja)

basecoat-cli is deprecated in Basecoat 1.4.5. Copy or include official server
templates directly from the installed package:
- Nunjucks: node_modules/basecoat-css/templates/nunjucks
- Jinja: node_modules/basecoat-css/templates/jinja

## Sidebar FSM vs Basecoat sidebar controller

Semantic recipe "collapsible-navigation" models interaction states, events,
guards, and transitions for agent planning. It does not drive the DOM.

Basecoat's sidebar controller owns runtime behavior: call element.toggle(),
and keep aria-hidden plus inert in sync with the open/closed visual state.
Wire header Menu buttons with aria-controls pointing at the sidebar id.
Do not invent a parallel JS FSM that fights toggle()/aria-hidden/inert.
Use get_fsm_recipe("collapsible-navigation") or get_fsm_recipe("navigation") for
planning vocabulary, then implement with the Basecoat sidebar controller.

Basecoat JS controllers should be bundled by your framework (e.g. Astro scripts, Next.js client components).
Ensure scripts that initialize Basecoat are executed only on the client side.

Badge, Button, Card, Empty, Input, Item, Table, Attachment, Bubble, Direction,
Marker, Message, MessageScroller, Questionnaire, and Trace need no Basecoat JS
(CodeBlock uses optional "basecoat-css/code-block" for copy buttons; Carousel uses
optional "basecoat-css/carousel" for prev/next buttons).
Dialog (<dialog class="dialog">) and Alert Dialog (<dialog class="alert-dialog">)
use native showModal() and close(). Sheet uses <dialog class="sheet" data-side="right">
with "basecoat-css/drawer". Give dialogs an inner surface and connect headings
through aria-labelledby. Do not assume a data attribute alone opens a dialog.

Tabs requires both the runtime and tabs controller. Use .tabs, a role="tablist"
container, role="tab" buttons with aria-controls/aria-selected and roving
tabindex, and labelled role="tabpanel" panels; mark inactive panels hidden.
Use unique IDs when rendering multiple instances.

## Navigation, DOM Morphing, and Mutation Lifecycle

Basecoat initializes on page load and observes inserted DOM. After manual HTML
insertion, window.basecoat.initAll() initializes missing instances without
duplicating existing ones. Normal full-page Astro navigation needs no router hook.

For multi-phase DOM swaps or morphs (e.g. HTMX / Idiomorph / View Transitions),
pause and batch mutation observation with window.basecoat.deferMutations():
    const release = window.basecoat.deferMutations();
    try {
      await updateDomAndSettle();
    } finally {
      release();
    }

If the application enables Astro ClientRouter, bundled modules execute once.
Register an astro:page-load listener in the same processed script after imports:
    const initBasecoat = () => {
      const browser = window as Window & {
        basecoat?: {
          initAll(options?: { force?: boolean }): void;
          deferMutations(): () => void;
        };
      };
      browser.basecoat?.initAll();
    };
    document.addEventListener("astro:page-load", initBasecoat);

That event covers initial and subsequent ClientRouter navigation. Keep shared
runtime imports and this listener in one layout script. Bind application-owned
dialog triggers after navigation as well, using idempotent binding or event
delegation. For cached DOM that was already initialized, initAll({ force: true })
destroys and recreates instances; use deliberately because it resets transient
interaction state. Do not force-reset persistent components on every navigation.

## Offline Standalone HTML (Local Distribution Assets)

For standalone HTML without a bundler, copy the compiled distribution files
from node_modules/basecoat-css/dist/ into local /assets/ and load locally:
    <link rel="stylesheet" href="/assets/basecoat.cdn.min.css">
    <script src="/assets/basecoat.min.js" defer></script>
    <script src="/assets/tabs.min.js" defer></script>

Never ship external CDN links in offline/production templates. Arbitrary Tailwind
utilities added to a prototype still need a Tailwind build if absent from the
shipped stylesheet. Do not combine the standalone stylesheet with the production CSS build.

## Migration and References

Basecoat 1.4.5 uses .btn with data-variant/data-size and semantic component roots
such as .card, .dialog, .sheet, and .tabs. The optional "basecoat-css/compat"
stylesheet belongs after Basecoat only while migrating pre-1.0 aliases; new
markup should use the current API. Icons are not bundled. Preserve upstream MIT attribution.

References (offline-first):
- basecoat://skills/core
- basecoat://design/theming
- basecoat://design/rhythm
- Upstream docs: basecoatui.com/installation/, basecoatui.com/components/dialog/, basecoatui.com/components/tabs/
`;
