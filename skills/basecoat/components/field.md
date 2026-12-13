---
name: field
description: Basecoat UI Field and Fieldset component reference, DOM anatomy, dual-invalid contract, and anti-patterns.
---

# Field (`field`)

## Overview & Intent
Associates labels, form controls, descriptions, and validation errors in accessible layouts using `.field`, `.fieldset`, and `.field-separator`.

## Anatomy & DOM Structure
```html
<fieldset class="fieldset">
  <legend>Profile</legend>
  <p>This appears on invoices and emails.</p>
  <div role="group" aria-label="Profile fields">
    <div role="group" class="field">
      <label for="name">Full name</label>
      <input id="name" type="text" placeholder="Evil Rabbit" aria-describedby="name-desc" />
      <p id="name-desc">Your public display name.</p>
    </div>
    <div role="group" class="field" data-invalid="true">
      <label for="username">Username</label>
      <input id="username" type="text" aria-invalid="true" aria-describedby="username-error" />
      <p id="username-error" role="alert">Choose another username.</p>
    </div>
  </div>
</fieldset>
```

## Variants & Orientations
- `data-orientation="horizontal"` or `data-orientation="responsive"` on `.field`.
- `data-invalid="true"` (or `data-invalid`) on `.field` paired with `aria-invalid="true"` on the control and `role="alert"` on the error `<p>`.
- `.field-separator` wraps `<hr role="separator" />` and an optional centered `<span>`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Orphaned input without .field wrapper, label for/id, or dual invalid attributes -->
<div><div>Email</div><input type="text" /></div>
```
