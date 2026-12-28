---
name: alert
description: Basecoat UI Alert component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Alert (`alert`)

## Overview & Intent
Prominent banner message communicating system status, warnings, or errors without blocking user navigation.

## Anatomy & DOM Structure
```html
<div class="alert">
  <svg data-icon="inline-start" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
  <h2>Heads up!</h2>
  <section>You can add components and dependencies to your app.</section>
</div>
```

## Variants & Modifiers
`data-variant="default | destructive"` (optional direct child `<footer>` aligns actions inline-end; do not omit the `<section>` wrapper for body text).

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| default | `class="alert"` | Standard informative message |
| destructive | `role="alert" data-variant="destructive"` | Critical error notice |
| dismissed | `hidden` or removed from DOM | User dismiss action |

## `data-icon` Placement
`data-icon="inline-start"` on alert icon. Zero manual sizing classes on SVG.

## Correct HTML Example
```html
<div role="alert" class="alert" data-variant="destructive">
  <svg data-icon="inline-start" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
  <h2>Payment Failed</h2>
  <section>Please update your payment method to avoid suspension.</section>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Raw hardcoded red hex codes, missing .alert class, or omitted <section> wrapper -->
<div class="bg-red-500 text-white p-4 rounded" role="alert">
  <span>Error message</span>
</div>
```
