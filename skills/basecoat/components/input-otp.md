---
name: input-otp
description: Basecoat UI Input OTP component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Input OTP (`input-otp`)

## Overview & Intent
A single native `<input>` presented visually as discrete one-time-code slots. Keeps one keyboard target and one form submission value.

## Anatomy & DOM Structure
```html
<div class="input-otp" id="otp-demo">
  <input class="input" id="otp-code" type="text" name="code" aria-label="Verification code" inputmode="numeric" autocomplete="one-time-code" spellcheck="false" maxlength="6" value="" dir="ltr" />
  <div aria-hidden="true">
    <div><span></span><span></span><span></span><span></span><span></span><span></span></div>
  </div>
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/input-otp` (renders visual slots and syncs caret/selection).
- The total `<span>` count across groups inside `<div aria-hidden="true">` must match `maxlength`.
- Add `data-filter` with `pattern="[0-9]+"` to reject invalid characters on typing/pasting; call `el.refresh()` after setting `.value` programmatically.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Six separate input elements splitting paste and autofill -->
<div class="flex gap-2"><input maxlength="1" /><input maxlength="1" /></div>
```
