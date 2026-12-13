---
name: button-group
description: Basecoat UI Button Group component reference, DOM anatomy, separators, and anti-patterns.
---

# Button Group (`button-group`)

## Overview & Intent
Groups related buttons, inputs, or menus with shared borders and spacing using `.button-group`.

## Anatomy & DOM Structure
```html
<div role="group" aria-label="Message actions" class="button-group">
  <button type="button" class="btn" data-variant="outline">Archive</button>
  <button type="button" class="btn" data-variant="outline">Report</button>
</div>
```

## Variants & Modifiers
- `data-orientation="vertical"` stacks controls vertically.
- Place `<hr role="separator" />` between items for a visible split divider.
- Direct child `<span>`, `<label>`, or `<output>` renders non-interactive text segments; `.btn` labels work for grouped toggles.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Manual -space-x-px and rounded-r-none/rounded-l-none border hacks -->
<div class="flex -space-x-px"><button class="btn rounded-r-none">A</button><button class="btn rounded-l-none">B</button></div>
```
