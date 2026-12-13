---
name: navigation-menu
description: Basecoat UI Navigation Menu component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Navigation Menu (`navigation-menu`)

## Overview & Intent
Top-level website navigation landmark (`<nav class="navigation-menu">`) with expandable popover panels and direct links.

## Anatomy & DOM Structure
```html
<nav class="navigation-menu" aria-label="Main navigation">
  <ul>
    <li>
      <button type="button" aria-expanded="false" aria-controls="nav-docs">Docs</button>
      <div id="nav-docs" data-popover aria-hidden="true" inert>
        <ul><li><a href="#intro">Introduction</a></li></ul>
      </div>
    </li>
    <li><a href="#about">About</a></li>
  </ul>
</nav>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/navigation-menu`.
- CSS (selective): `popover.css`, `navigation-menu.css`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Generic div links missing nav landmark, aria-label, or popover panel wiring -->
<div class="flex gap-4"><a href="/">Home</a></div>
```
