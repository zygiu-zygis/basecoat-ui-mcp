---
name: hover-card
description: Basecoat UI Hover Card component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Hover Card (`hover-card`)

## Overview & Intent
Contextual preview popup displayed when hovering or focusing an interactive anchor.

## Anatomy & DOM Structure
```html
<div class="hover-card">
  <a href="/user/zygis" class="btn" data-variant="link">@zygis</a>
  <div data-popover data-side="bottom" data-align="start" class="w-72 rounded-lg bg-popover p-4 text-popover-foreground shadow-md">
    <div class="flex flex-col gap-2">
      <p class="text-sm font-semibold">Zygimantas Jasiulionis</p>
      <p class="text-xs text-muted-foreground">Chief AI Engineer</p>
    </div>
  </div>
</div>
```

## Variants & Modifiers
- Requires both `basecoat-css/components/popover.css` (base `[data-popover]` positioning/z-index) and `basecoat-css/components/hover-card.css` in modular CSS imports.
- Pure CSS `:hover` and `:focus-visible` have no JS viewport collision flip: set `data-side="top|bottom|left|right"` and `data-align="start|center|end"` explicitly near viewport edges.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | `:not(:hover, :focus-within)` on `.hover-card` | Default state |
| open | `:hover` or `:focus-visible` on first child | Hover or keyboard focus entered |

## `data-icon` Placement
None.

## Correct HTML Example
```html
<div class="hover-card">
  <a href="#details" class="btn" data-variant="link">View details</a>
  <div data-popover data-side="bottom" data-align="center" class="w-64 rounded-lg bg-popover p-4 text-popover-foreground shadow-md">
    <p class="text-xs text-muted-foreground">Contextual preview text.</p>
  </div>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Hover card inaccessible to keyboard focus (Tab) -->
<span onmouseover="show()">Hover me</span>
```
