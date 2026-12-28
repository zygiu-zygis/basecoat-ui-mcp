---
name: tabs
description: Basecoat UI Tabs component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Tabs (`tabs`)

## Overview & Intent
Peer view switcher organizing related content into tabbed panels.

## Anatomy & DOM Structure
```html
<div class="tabs flex flex-col gap-4" data-state="active" data-fsm-recipe="tabs" data-fsm-state="active">
  <nav role="tablist" aria-label="Views">
    <button type="button" role="tab" id="tab-1" aria-controls="panel-1" aria-selected="true" data-state="active">Overview</button>
  </nav>
  <section role="tabpanel" id="panel-1" aria-labelledby="tab-1" data-state="active">Overview panel</section>
</div>
```

## Variants & Modifiers
- Pill tabs (default), underline tabs (`data-variant="line"`).
- **JS-free link navigation (Basecoat 1.5.2)**: use `<nav class="tabs" aria-label="Sections">` with `<a href="..." aria-current="page">` (or `aria-current="true"`). When there is no `[role="tablist"]`, `basecoat-css/tabs` is not required and does not initialize the nav element.

```html
<nav class="tabs" aria-label="Settings">
  <a href="/settings/general" aria-current="page">General</a>
  <a href="/settings/billing">Billing</a>
</nav>
```

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| active | data-state="active" aria-selected="true" | Selected tab button & visible panel |
| inactive | data-state="inactive" aria-selected="false" hidden | Inactive tab & hidden panel |

## `data-icon` Placement
data-icon="inline-start" on tab triggers.

## Correct HTML Example
```html
<div class="tabs flex flex-col gap-4" data-state="active" data-fsm-recipe="tabs" data-fsm-state="active">
  <nav role="tablist" aria-label="Settings">
    <button type="button" role="tab" id="t-gen" aria-controls="p-gen" aria-selected="true" data-state="active">General</button>
  </nav>
  <section role="tabpanel" id="p-gen" aria-labelledby="t-gen" data-state="active">Content</section>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Tabs missing role="tablist" or mismatched aria-controls IDs -->
<div class="flex gap-2"><span>Tab 1</span><span>Tab 2</span></div>
```
