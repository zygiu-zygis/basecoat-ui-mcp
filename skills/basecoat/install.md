# Basecoat UI Installation & Framework Integration (v1.5.2)

Basecoat UI is framework-agnostic. It compiles to zero runtime overhead for plain HTML, Astro, Next.js, SvelteKit, Vite, Nunjucks/Jinja, and HTMX.

## Core Packages

```bash
npm install basecoat-css@1.5.2 tailwindcss@4 @tailwindcss/vite@4
```

## Global Stylesheet Setup

Import Tailwind CSS v4 first, then one Basecoat style bundle (`vega`, `nova`, `maia`, `lyra`, `mira`, `luma`, `sera`, or `rhea`). Load optional `typeset.css` (semantic prose/Markdown) or `compat` (pre-1.0 class migration only) after Basecoat.

```css
/* src/styles/global.css */
@import "tailwindcss";
@import "basecoat-css/vega";
/* Optional: rendered Markdown & prose typography */
/* @import "basecoat-css/typeset.css"; */
/* Optional: pre-1.0 legacy class migration only */
/* @import "basecoat-css/compat"; */

/* Custom project theme overrides (optional) */
@import "./theme.css";
```

Do not load another full Tailwind build after Basecoat, and do not import two style bundles on top of each other. For custom style packs, import `basecoat-css/base` instead of a named style bundle.

---

## JavaScript Modules & Lifecycle (Basecoat 1.5.2)

Most components are CSS-only. For interactive controllers, import the runtime (`basecoat-css/basecoat`) once before individual component modules:

- `basecoat-css/accordion`, `basecoat-css/carousel`, `basecoat-css/chart` (requires Chart.js), `basecoat-css/code-block`
- `basecoat-css/combobox`, `basecoat-css/command`, `basecoat-css/context-menu`, `basecoat-css/date-picker` (requires Flatpickr + `popover`)
- `basecoat-css/drawer` (registers both `.drawer` and `.sheet`), `basecoat-css/dropdown-menu`, `basecoat-css/input-otp`
- `basecoat-css/menubar`, `basecoat-css/navigation-menu`, `basecoat-css/popover`, `basecoat-css/range`, `basecoat-css/resizable`
- `basecoat-css/select`, `basecoat-css/sidebar`, `basecoat-css/tabs` (only for stateful `[role="tablist"]`; JS-free `<nav class="tabs">` link navigation uses `aria-current="page|true"`), `basecoat-css/toast`

### Runtime Lifecycle API

- `window.basecoat.initAll()`: initializes newly inserted Basecoat components that are not already live.
- `window.basecoat.initAll({ force: true })`: destroys existing component instances before reinitializing them (use after HTMX history restore or cached DOM swaps; resets transient state like open menus).
- `window.basecoat.refresh(element)`: updates an initialized instance after programmatic DOM or value changes (for example `input-otp` or `context-menu`). `resizable` groups also expose `group.refresh()` and preserve the current split when a separator is replaced dynamically.
- `window.basecoat.deferMutations()`: returns a `release()` lease function so Basecoat holds mutation initialization/cleanup until multi-step DOM swaps settle:

```js
const release = window.basecoat.deferMutations();
try {
  await updateDOMAndSettle();
} finally {
  release();
}
```

---

## Templates (Jinja & Nunjucks) - `basecoat-cli` Deprecated

`basecoat-cli` is deprecated. Official Jinja and Nunjucks macro templates ship directly inside `basecoat-css`:

```bash
cp -R node_modules/basecoat-css/templates/nunjucks ./templates/basecoat
# or for Python / Jinja:
cp -R node_modules/basecoat-css/templates/jinja ./templates/basecoat
```

---

## 1. Astro Integration

```javascript
// astro.config.mjs
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
});
```

Layout inclusion:
```astro
---
import '../styles/global.css';
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <script is:inline>
      try {
        var m = localStorage.getItem('themeMode');
        document.documentElement.classList.toggle('dark', m === 'dark' || (m !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches));
      } catch (e) {}
    </script>
  </head>
  <body class="bg-background text-foreground antialiased min-h-screen">
    <slot />
    <script>
      import 'basecoat-css/basecoat';
    </script>
  </body>
</html>
```

---

## 2. Vanilla HTML & Vite Integration

```javascript
// vite.config.js
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
});
```

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="stylesheet" href="/src/styles/global.css" />
  </head>
  <body class="bg-background text-foreground">
    <main class="container mx-auto p-6">
      <article class="card p-6">
        <h2 class="text-xl font-semibold">Hello Basecoat</h2>
      </article>
    </main>
  </body>
</html>
```

---

## 3. Next.js App Router (Tailwind v4)

```css
/* src/app/globals.css */
@import "tailwindcss";
@import "basecoat-css/vega";
```

```tsx
// src/app/layout.tsx
import './globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=localStorage.getItem('themeMode');document.documentElement.classList.toggle('dark',m==='dark'||(m!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches));}catch(e){}`,
          }}
        />
      </head>
      <body className="bg-background text-foreground min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
```

---

## 4. SvelteKit Integration

```javascript
// vite.config.ts
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit(), tailwindcss()],
});
```

---

## 5. HTMX / Go / Python / Rails Integration

Serve compiled `.cdn.min.css` and `dist/js/{basecoat,component}.min.js` from `node_modules/basecoat-css/dist` (or copy templates from `node_modules/basecoat-css/templates/{nunjucks,jinja}`). Wrap multi-step HTMX swaps with `window.basecoat.deferMutations()` and call `window.basecoat.initAll({ force: true })` on history cache restores.
