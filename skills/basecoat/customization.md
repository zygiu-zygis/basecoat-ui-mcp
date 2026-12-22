# Basecoat UI Customization, Style Packs & Typeset

Tailwind CSS v4 introduces `@theme inline` to bind design tokens directly into your CSS build. Basecoat UI 1.4.5 pairs this with 8 curated style packs, optional `typeset.css` for rich prose/Markdown, and an optional `compat` migration layer.

## Tailwind CSS v4 @theme inline

```css
@import "tailwindcss";
@import "basecoat-css/vega";

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}
```

## Dark Mode Class Strategy & Single Resolver

Basecoat UI 1.4.5 uses `@custom-variant dark (&:is(html.dark *));` and relies on a single class-based dark mode resolver (`html.dark`). Do NOT mix with `@media (prefers-color-scheme: dark)` in CSS, and do NOT put unlayered element resets (`a`, `button`, `svg`) outside `@layer base`.

### 1. No-Flash Head Bootstrap Script
Insert this inline script in the `<head>` of every server-rendered page before styles paint:
```html
<script>
  try {
    var m = localStorage.getItem('themeMode');
    document.documentElement.classList.toggle('dark', m === 'dark' || (m !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches));
  } catch (e) {}
</script>
```

### 2. Runtime Controller
`basecoat-css/basecoat` registers `window.basecoat.theme`:
- `window.basecoat.theme.get()`: returns `"dark"` or `"light"`.
- `window.basecoat.theme.set(mode)`: sets `"dark"` or `"light"`, updates `html.dark`, stores `localStorage.themeMode`, and dispatches `basecoat:themechange`.
- `window.basecoat.theme.toggle()`: toggles between `"dark"` and `"light"`.

### 3. Native Select Dark Mode Rule
```css
:root { color-scheme: light; }
.dark { color-scheme: dark; }
.dark select, .dark select option {
  background-color: var(--card);
  color: var(--foreground);
  color-scheme: dark;
}
```

## The 8 Style Packs

| Pack | Import | Aesthetic |
|---|---|---|
| **Vega** (default) | `@import "basecoat-css/vega";` | Standard shadcn/ui New York v4: `rounded-md` buttons, `rounded-xl` cards, balanced spacing |
| **Nova** | `@import "basecoat-css/nova";` | Modern SaaS: `rounded-lg` buttons, `rounded-xl` ring cards, compact vertical rhythm |
| **Maia** | `@import "basecoat-css/maia";` | Organic modern: `rounded-4xl` pill buttons, `rounded-2xl` cards |
| **Lyra** | `@import "basecoat-css/lyra";` | High-density technical: `rounded-none` buttons/cards, compact typography |
| **Mira** | `@import "basecoat-css/mira";` | Editorial compact: `rounded-md` relaxed controls, `rounded-lg` cards |
| **Luma** | `@import "basecoat-css/luma";` | Soft modern: `rounded-4xl` controls, soft `ring-foreground/5` elevation |
| **Sera** | `@import "basecoat-css/sera";` | Architectural flat: `rounded-none` uppercase font-semibold buttons |
| **Rhea** | `@import "basecoat-css/rhea";` | Modern curved: `rounded-2xl` buttons and cards |

For a full custom style pack, import the styleless base and your own style file:
```css
@import "tailwindcss";
@import "basecoat-css/base";
@import "./styles/custom.css";
```

## Typeset (`basecoat-css/typeset.css`)

Import `basecoat-css/typeset.css` after Basecoat when rendering Markdown or rich prose:
```css
@import "tailwindcss";
@import "basecoat-css/vega";
@import "basecoat-css/typeset.css";
```
- Wrap prose in `<article class="typeset">`. It supports dark mode, RTL, and streaming append without restyling earlier blocks.
- Exclude embedded Basecoat components with `not-typeset` or `data-not-typeset` (and add `mt-(--typeset-flow)` when spacing after prose).
- Wrap wide tables in `<div class="typeset-scroll" role="region" aria-label="..." tabindex="0">`.
- Configure rhythm with `--typeset-font-body`, `--typeset-font-heading`, `--typeset-font-mono`, `--typeset-size`, `--typeset-leading`, and `--typeset-flow`.

## Compatibility (`basecoat-css/compat`)

Basecoat 1.0+ uses `data-variant` and `data-size` instead of legacy `btn-primary` / `btn-sm` / `badge-secondary` classes. If migrating legacy markup, load `@import "basecoat-css/compat";` after Basecoat temporarily. New code should always use the 1.x API.
