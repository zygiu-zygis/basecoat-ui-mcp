---
name: menubar
description: Basecoat UI Menubar component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Menubar (`menubar`)

## Overview & Intent
Desktop application horizontal menu bar with a single Tab stop and arrow-key navigation across popover menus.

## Anatomy & DOM Structure
```html
<div class="menubar" role="menubar" aria-label="Editor">
  <div role="none">
    <button type="button" role="menuitem" id="mb-edit" aria-haspopup="menu" aria-expanded="false" aria-controls="mb-edit-menu">Edit</button>
    <div id="mb-edit-menu" role="menu" aria-labelledby="mb-edit" data-popover aria-hidden="true" inert>
      <div role="menuitem">Undo</div>
      <div role="menuitem">Redo</div>
    </div>
  </div>
  <div role="none">
    <button type="button" role="menuitem" tabindex="-1" id="mb-help" aria-haspopup="menu" aria-expanded="false" aria-controls="mb-help-menu">Help</button>
    <div id="mb-help-menu" role="menu" aria-labelledby="mb-help" data-popover aria-hidden="true" inert>
      <a role="menuitem" tabindex="-1" href="#docs">Docs</a>
    </div>
  </div>
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/menubar`.
- CSS (selective): `popover.css`, `dropdown-menu.css`, `menubar.css`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Horizontal list without role="menubar", div[role="none"], or inert popover panels -->
<div class="flex gap-4"><div>File</div><div>Edit</div></div>
```
