---
name: select
description: Basecoat UI Select component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Select (`select`)

## Overview & Intent
Custom listbox of options triggered by a button with native hidden-input form submission (`basecoat-css/select`). For a zero-JS native `<select class="select">`, see `native-select`.

## Anatomy & DOM Structure
```html
<div id="s" class="select" data-placeholder="Choose">
  <button type="button" id="s-t" aria-haspopup="listbox" aria-expanded="false" aria-controls="s-l"><span>Choose</span></button>
  <div id="s-p" data-popover aria-hidden="true">
    <div role="listbox" id="s-l" aria-orientation="vertical" aria-labelledby="s-t">
      <div id="s-a" role="option" data-value="a">Alpha</div>
      <div id="s-b" role="option" data-value="b" aria-disabled="true">Beta</div>
    </div>
  </div>
  <input type="hidden" name="choice" value="" />
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/select`.
- Supports `data-size="sm"` on trigger, `aria-multiselectable="true"` on listbox, `data-close-on-select="true"`, `data-format="object"`, and `data-label` on options.
- Supports `data-side` and `data-align` on `[data-popover]`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Omitting the direct-child hidden input or trigger span -->
<div class="select"><button type="button">Choose</button></div>
```
