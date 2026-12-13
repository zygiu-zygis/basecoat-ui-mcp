---
name: context-menu
description: Basecoat UI Context Menu component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Context Menu (`context-menu`)

## Overview & Intent
Contextual menu opened at the pointer on right-click or beside a keyboard-focused target (Shift+F10 / Menu key).

## Anatomy & DOM Structure
```html
<div class="context-menu w-full max-w-xs">
  <div id="ctx-target" tabindex="0" aria-controls="ctx-menu" class="flex aspect-video w-full items-center justify-center rounded-xl border border-dashed text-sm">Right click here</div>
  <div id="ctx-menu" role="menu" aria-labelledby="ctx-target" popover="manual" hidden>
    <div role="menuitem">Back</div>
    <div role="menuitem" aria-disabled="true">Forward</div>
    <div role="menuitem">Reload</div>
  </div>
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/context-menu`.
- Supports `role="menuitemcheckbox"`, `role="menuitemradio"`, `data-variant="destructive"`, `data-inset`, `<kbd>`, and `<hr role="separator" />`.
- API: `contextMenu.open()`, `contextMenu.close()`, `contextMenu.refresh()`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: High z-index div lacking popover="manual" and aria-controls/aria-labelledby wiring -->
<div class="fixed z-[9999] bg-white border">Menu</div>
```
