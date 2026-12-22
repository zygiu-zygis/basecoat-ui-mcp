---
name: tooltip
description: Basecoat UI Tooltip component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Tooltip (`tooltip`)

## Overview & Intent
Small contextual popup hint displayed on hover or keyboard focus.

## Anatomy & DOM Structure
```html
<button class="btn" data-variant="outline" data-tooltip="Tooltip text" data-side="bottom" data-align="center">Hover</button>
```

## Variants & Modifiers
Top tooltip (default), bottom, left, right tooltip.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | data-tooltip="..." on the trigger | Default state |
| open | shown by Basecoat CSS, no script | Hover or focus entered |

## `data-icon` Placement
None.

## Correct HTML Example
```html
<button class="btn" data-variant="outline" data-tooltip="Tooltip text" data-side="bottom" data-align="center">Hover</button>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Tooltip triggered only on mouse hover that cannot be reached via keyboard Tab -->
<span title="Tooltip">Info</span>
```
