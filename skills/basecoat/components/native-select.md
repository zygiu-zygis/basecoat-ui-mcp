---
name: native-select
description: Basecoat UI Native Select component reference, DOM anatomy, dark mode, and anti-patterns.
---

# Native Select (`native-select`)

## Overview & Intent
Styled native HTML `<select class="select">` element for accessible, zero-JS dropdown selection.

## Anatomy & DOM Structure
```html
<select class="select" aria-label="Fruit">
  <option value="">Select a fruit</option>
  <option value="apple">Apple</option>
  <option value="banana">Banana</option>
</select>
```

## Dark Mode Note
Include `color-scheme: dark;` on `.dark` and `background-color: var(--card); color: var(--foreground);` on `.dark select, .dark select option` so native popups remain readable in dark mode.

## Correct HTML Example
```html
<div role="group" class="field">
  <label for="country">Country</label>
  <select id="country" class="select w-full">
    <option value="lt">Lithuania</option>
    <option value="de">Germany</option>
  </select>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Unlabeled select without id/label or aria-label -->
<select class="select"><option>Admin</option></select>
```
