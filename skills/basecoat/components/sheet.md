---
name: sheet
description: Basecoat UI Sheet component reference, DOM anatomy, data-side, JS lifecycle, and anti-patterns.
---

# Sheet (`sheet`)

## Overview & Intent
Modal panel anchored to a viewport edge using native `<dialog class="sheet">` for viewing or editing contextual details alongside the page.

## Anatomy & DOM Structure
```html
<button type="button" class="btn" data-variant="outline" onclick="document.getElementById('sheet-demo').showModal()">Open sheet</button>
<dialog id="sheet-demo" class="sheet" data-side="right" aria-labelledby="sheet-title" aria-describedby="sheet-desc">
  <div>
    <header>
      <h2 id="sheet-title">Edit profile</h2>
      <p id="sheet-desc">Make changes to your profile here.</p>
    </header>
    <section class="px-4"><p class="text-sm text-muted-foreground">Panel content goes here.</p></section>
    <footer>
      <button type="button" class="btn" onclick="this.closest('dialog').close()">Save</button>
      <button type="button" class="btn" data-variant="outline" onclick="this.closest('dialog').close()">Close</button>
    </footer>
    <button type="button" class="btn" data-variant="ghost" data-size="icon-sm" aria-label="Close sheet" onclick="this.closest('dialog').close()">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>
  </div>
</dialog>
```

## Variants & Modifiers
- `data-side="top | right | bottom | left"` (`right` by default).
- JS: `basecoat-css/basecoat` + `basecoat-css/drawer` (registers both `.drawer` and `.sheet` for backdrop click and animated closing).
- CSS (selective): `basecoat-css/components/sheet.css`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Fixed div overlay lacking native dialog focus trap or missing direct child div surface -->
<div class="fixed right-0 top-0 h-full w-96 bg-white shadow-xl">Sheet</div>
```
