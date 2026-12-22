---
name: dropdown-menu
description: Basecoat UI Dropdown Menu component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Dropdown Menu (`dropdown-menu`)

## Overview & Intent
Action menu anchored to a trigger button with keyboard navigation.

## Anatomy & DOM Structure
```html
<div id="actions" class="dropdown-menu">
  <button type="button" id="actions-trigger" class="btn" data-variant="outline" aria-haspopup="menu" aria-controls="actions-menu" aria-expanded="false">Actions</button>
  <div id="actions-popover" data-popover aria-hidden="true">
    <div role="menu" id="actions-menu" aria-labelledby="actions-trigger">
      <button type="button" role="menuitem">Edit</button>
    </div>
  </div>
</div>
```

## Variants & Modifiers
Standard action menu, menu with separators and item badges.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | aria-expanded="false", [data-popover] aria-hidden="true" | Initial state |
| open | aria-expanded="true", [data-popover] aria-hidden="false" | Button clicked |

## `data-icon` Placement
data-icon="inline-end" on a trailing chevron, when the trigger button has one.

## Correct HTML Example
```html
<div id="actions" class="dropdown-menu">
  <button type="button" id="actions-trigger" class="btn" data-variant="outline" aria-haspopup="menu" aria-controls="actions-menu" aria-expanded="false">Actions</button>
  <div id="actions-popover" data-popover aria-hidden="true">
    <div role="menu" id="actions-menu" aria-labelledby="actions-trigger">
      <button type="button" role="menuitem">Edit</button>
    </div>
  </div>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Missing aria-expanded on trigger and missing role="menu" on popover -->
<div><button>Open</button><div class="absolute">Menu</div></div>
```
