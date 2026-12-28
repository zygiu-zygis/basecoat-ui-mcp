---
name: resizable
description: Basecoat UI Resizable component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Resizable (`resizable`)

## Overview & Intent
Two panels separated by a keyboard- and pointer-draggable separator handle (`basecoat-css/resizable`).

## Anatomy & DOM Structure
```html
<div class="resizable h-48 rounded-lg border" style="--resizable-size: 40">
  <div id="res-files"><div class="p-4 text-sm">Files</div></div>
  <div role="separator" aria-label="Resize files" aria-controls="res-files" aria-orientation="vertical"></div>
  <div><div class="p-4 text-sm">Preview</div></div>
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/resizable` (exposes `group.setSize(percent)` and Basecoat 1.5.2 `group.refresh()`; dynamic separator replacement preserves the current split).
- Set `--resizable-size` (0-100) for initial primary panel percentage; set `aria-valuemin`/`aria-valuemax` to clamp bounds.
- Use `aria-orientation="horizontal"` to stack panels vertically; supports nested `.resizable` groups and `dir="rtl"`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Fixed widths without role="separator" aria-controls binding -->
<div class="flex"><div class="w-64">Panel 1</div><div class="w-64">Panel 2</div></div>
```
