---
name: button
description: Basecoat UI Button component reference, data-variant, data-size, data-icon, and anti-patterns.
---

# Button (`button`)

## Overview & Intent
Interactive `<button>` or navigation `<a>` styled with `class="btn"` plus `data-variant` and `data-size` attributes.

## Anatomy & DOM Structure
```html
<button type="button" class="btn">Primary</button>
<button type="button" class="btn" data-variant="outline" data-size="sm">Outline</button>
<button type="button" class="btn" data-variant="ghost" data-size="icon-sm" aria-label="Settings">
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/></svg>
</button>
```

## Variants & Modifiers
- `data-variant="primary | secondary | outline | ghost | link | destructive"` (omit for primary).
- `data-size="xs | sm | default | lg | icon | icon-xs | icon-sm | icon-lg"`.
- `data-icon="inline-start | inline-end"` on inline SVGs when paired with text (never put `size-*` on `data-icon` SVG).
- Never use pre-1.0 classes like `btn-primary`, `btn-sm`, or `btn-ghost` unless `basecoat-css/compat` is loaded for migration.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Pre-1.0 btn-primary class or missing aria-label on icon-only button -->
<button class="btn btn-primary btn-xs" data-size="icon"><svg class="w-4 h-4"></svg></button>
```
