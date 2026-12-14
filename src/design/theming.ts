// Author and maintainer: Žygimantas Jasiulionis / Intellmedia.
export const THEMING = `# Basecoat 1.4.5 theming contract (light/dark, tokens, controls, layers)

Use this before restyling, auditing, or "making it look like shadcn". Do not
grep minified basecoat CSS in node_modules; the facts below are the contract.

## Tokens & Typeset
- basecoat-css 1.4.5 ships the shadcn/ui neutral oklch palette on :root and .dark:
  --background --foreground --card --popover --primary --secondary --muted
  --accent --destructive --border --input --ring --chart-1..5 --sidebar-*,
  plus --radius. .dark also sets color-scheme: dark.
- Optional prose/chat typography stylesheet: @import "basecoat-css/typeset";
  exposes --typeset-size, --typeset-leading, and --typeset-flow for rendered
  Markdown, articles, and streaming AI chat/trace panels.
- The default color palette used is "neutral" (zinc/neutral). Override tokens in
  theme.css AFTER basecoat, for BOTH :root and .dark, when applying another
  shadcn/ui palette (slate, stone, gray, red, blue, etc.).
  Never invent a parallel palette (--bg-canvas, --border-strong) that bypasses
  these tokens; components will not follow it and light/dark drift apart.
- Keep semantic status colors (success/warning/danger) as extra tokens defined
  in both scopes.

## CSS Cascade Layers (Unlayered Reset Pitfall)
- Tailwind v4 + Basecoat 1.4.5 place utilities in @layer utilities and components
  in @layer components.
- NEVER write unlayered element resets such as \`a { color: inherit; }\`,
  \`button { background: transparent; }\`, or \`svg { display: block; }\` outside
  \`@layer base { ... }\`. Unlayered rules beat @layer utilities and break
  \`<a class="btn text-primary-foreground">\` and \`<svg class="hidden dark:block">\`.

## Dark mode: one strategy, one resolver
- Basecoat 1.4.5 base.css uses \`@custom-variant dark (&:is(html.dark *));\`.
- Strategy is class-based: html.dark. Do not also ship
  @media (prefers-color-scheme: dark) token blocks; mixing both leaks dark
  values into light mode for users with a dark OS.
- Runtime API: window.basecoat.theme.get() / set('light'|'dark') / toggle().
  set() persists localStorage key "themeMode" and dispatches
  "basecoat:themechange". Use it for toggles; do not write a second getTheme()
  with its own key or default. Toggle markup: get_component_details
  id "theme-switcher".
- No-flash bootstrap: one tiny inline script in <head>, before CSS paints,
  reading the SAME key and the SAME default as the runtime:
    <script>try{var m=localStorage.getItem('themeMode');
    document.documentElement.classList.toggle('dark',m==='dark');}catch(e){}</script>
  Add a matchMedia system fallback only if the product wants "system" as the
  default, and then apply the same fallback everywhere theme is resolved.
- Every server-rendered page (including login/error pages outside the app
  shell) must include the bootstrap, or it renders in the wrong mode.

## Style Packs (Presets: Vega, Nova, Maia, Lyra, Mira, Luma, Sera, Rhea)
Basecoat ships 8 distinct style packs matching shadcn/ui design families:
- **Vega** (default): Standard shadcn/ui aesthetic (rounded-md buttons, rounded-xl shadow-sm cards, balanced padding).
- **Nova**: Modern SaaS aesthetic (rounded-lg buttons, rounded-xl ring cards, compact vertical padding).
- **Maia**: Playful, organic modern aesthetic (rounded-4xl pill buttons, rounded-2xl cards, open:bg-muted/50).
- **Lyra**: High-density brutalist/technical aesthetic (rounded-none buttons/cards, text-xs typography, 1px rings).
- **Mira**: Editorial compact typography (rounded-md text-xs/relaxed buttons: xs=20px, sm=24px, default=28px, lg=32px; form-bar h-9=36px, rounded-lg cards).
- **Luma**: Soft modern aesthetic (rounded-4xl buttons, soft ring-foreground/5 cards).
- **Sera**: Clean architectural/flat aesthetic (rounded-none uppercase font-semibold buttons, shadow-sm cards).
- **Rhea**: Modern curved aesthetic (rounded-2xl buttons and cards).

### CSS Selection (Static)
Load one style pack directly in your application CSS after Tailwind:
    @import "tailwindcss";
    @import "basecoat-css/vega";
    /* Style pack alternatives: basecoat-css/nova, basecoat-css/maia, basecoat-css/lyra,
       basecoat-css/mira, basecoat-css/luma, basecoat-css/sera, basecoat-css/rhea */
    @import "basecoat-css/typeset"; /* optional prose/chat typography */

### Header Control Cluster (Style Preset Select + Theme Toggle)
Standard header action cluster:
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
        <span class="hidden dark:block"><svg class="lucide lucide-sun size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m-7.07-2.93 1.41-1.41m11.32-11.32 1.41-1.41M2 12h2m16 0h2m-2.93 7.07-1.41-1.41M6.34 6.34 4.93 4.93"/></svg></span>
        <span class="block dark:hidden"><svg class="lucide lucide-moon size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg></span>
      </button>
    </div>

## Form controls
- Use Basecoat control classes/elements (input, select, textarea,
  input[type=checkbox|radio], switch). Borders use --input, focus uses --ring.
  Do not hand-roll checkbox visuals with --foreground/--border-strong borders;
  they look too heavy in light mode.
- In Mira style pack, match button heights to sibling h-9 (36px) <input>/<select>
  controls explicitly using h-9 (since Mira data-size="lg" renders h-8 / 32px,
  which belongs on 32px wrapped gap-2 filter chips with .touch-target-44).
- Inside overflow-x-auto or overflow-hidden strips, use an inset focus ring
  (.focus-ring-inset or has-focus-visible:ring-2 on the wrapper) so keyboard
  focus outlines are never clipped.
- Never attach onchange="this.form.submit()" to <select>; pair selects with an
  explicit visible submit button so keyboard navigation does not jump focus.
- Native <select> and <option> dark mode contract:
  Set color-scheme: light on :root and color-scheme: dark on .dark (never
  <meta name="color-scheme" content="light dark"> alone). Style dark selects:
    .dark select, .dark select option { background-color: var(--card); color: var(--foreground); color-scheme: dark; }
    :root { color-scheme: light; }
  This prevents white-on-white native option popup menus on Linux and Windows.
- Browser autofill paints its own background. If needed, neutralize it with
  input:-webkit-autofill { -webkit-text-fill-color: var(--foreground);
  box-shadow: 0 0 0 1000px var(--background) inset;
  transition: background-color 9999s; } in theme.css.

## Typography and Tabular Numerals
- Keep one sans family with full Latin Extended coverage (e.g. Lithuanian
  ąčęėįšųūž) when replacing fonts; verify glyphs before shipping.
- Use tabular-nums for all numeric table cells and KPI metrics (e.g. text-2xl font-semibold tabular-nums)
  to ensure visual alignment stability during live updates.

## Surface Elevation & Contrast Pairings
- Always pair semantic surface tokens with high-contrast foreground counterparts:
  - bg-primary + text-primary-foreground
  - bg-card + text-card-foreground
  - bg-muted + text-foreground or text-muted-foreground
  - bg-popover + text-popover-foreground
- Satisfy WCAG 2.1 AA (min 4.5:1) and APCA Lc 60 surface contrast. Never pair bg-primary with text-primary.
- Surface elevation hierarchy: bg-background (ground) -> bg-card (surface) -> bg-popover with shadow-md (floating).

## Realistic Content Strategy
- Real domain identifiers: Use genuine invoice numbers (INV-2026-001), real user names, and dates.
- Clear action verbs: "Export CSV", "Create Invoice", "Save Changes" instead of ambiguous labels.
- Zero Lorem Ipsum: Completely avoid placeholder Latin or placeholder strings in all UI components.

## Verify
- validate_composition flags mixed media+class strategies, unlayered CSS resets,
  and custom theme storage keys in the source you pass. Then screenshot light AND
  dark, with an OS dark preference and an empty localStorage, before deploying.
`;
