---
name: theme-switcher
description: Basecoat UI Theme Switcher component reference, runtime API, no-flash script, and anti-patterns.
---

# Theme Switcher (`theme-switcher`)

## Overview & Intent
Toggle light and dark modes via `window.basecoat.theme.toggle()` with persistent `localStorage.themeMode` and `basecoat:themechange` events.

## Anatomy & DOM Structure
```html
<button type="button" aria-label="Toggle dark mode" data-tooltip="Toggle dark mode" data-side="bottom" onclick="window.basecoat.theme.toggle()" class="btn" data-variant="outline" data-size="icon-sm">
  <span class="sr-only dark:hidden">Switch to dark mode</span>
  <span class="sr-only hidden dark:inline">Switch to light mode</span>
  <span class="hidden dark:block" aria-hidden="true"><svg class="lucide lucide-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m-7.07-2.93 1.41-1.41m11.32-11.32 1.41-1.41M2 12h2m16 0h2m-2.93 7.07-1.41-1.41M6.34 6.34 4.93 4.93"/></svg></span>
  <span class="block dark:hidden" aria-hidden="true"><svg class="lucide lucide-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg></span>
</button>
```

## Dependencies & Setup
- JS: `basecoat-css/basecoat` (provides `window.basecoat.theme.{get,set,toggle}`).
- Add inline `<head>` bootstrap reading `localStorage.getItem('themeMode')` before styles to prevent flash.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Writing to a different localStorage key (e.g. 'theme') instead of 'themeMode' -->
<button onclick="document.documentElement.classList.toggle('dark')">Theme</button>
```
