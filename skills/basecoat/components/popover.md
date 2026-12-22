---
name: popover
description: Basecoat UI Popover component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Popover (`popover`)

## Overview & Intent
Non-modal floating content surface anchored to a trigger control.

## Anatomy & DOM Structure
```html
<div id="p" class="popover">
  <button id="p-t" type="button" class="btn" data-variant="outline" aria-expanded="false" aria-controls="p-c">Details</button>
  <div id="p-c" data-popover aria-hidden="true">
    <header><h4>Details</h4><p>Supporting information.</p></header>
  </div>
</div>
```

## Variants & Modifiers
Anchored popover, alignment options (start, center, end).

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | trigger aria-expanded="false", [data-popover] aria-hidden="true" | Default state |
| open | trigger aria-expanded="true", [data-popover] aria-hidden="false" | Trigger clicked |

## `data-icon` Placement
None.

## Correct HTML Example
```html
<div id="p" class="popover">
  <button id="p-t" type="button" class="btn" data-variant="outline" aria-expanded="false" aria-controls="p-c">Details</button>
  <div id="p-c" data-popover aria-hidden="true">
    <header><h4>Details</h4><p>Supporting information.</p></header>
  </div>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Overwriting popover background with raw white without dark mode token -->
<div class="absolute bg-white text-black p-4 border">Popover</div>
```
