---
name: date-picker
description: Basecoat UI Date Picker component reference, DOM anatomy, Flatpickr setup, and anti-patterns.
---

# Date Picker (`date-picker`)

## Overview & Intent
Choose a single date or date range from a Flatpickr-powered `.calendar` inside a `.popover`.

## Anatomy & DOM Structure
```html
<div class="date-picker field">
  <label for="dp-trigger">Date</label>
  <input type="date" name="date" hidden id="dp-value" />
  <div class="popover">
    <button type="button" class="btn w-full justify-between font-normal" id="dp-trigger" data-variant="outline" aria-haspopup="dialog" aria-controls="dp-popup" aria-expanded="false"><span>Pick a date</span></button>
    <div id="dp-popup" data-popover role="dialog" aria-modal="true" aria-label="Pick a date" aria-hidden="true" class="w-max p-0">
      <div class="calendar"><input aria-label="Calendar input" hidden /></div>
    </div>
  </div>
</div>
```

## Dependencies & Modifiers
- External: Load `flatpickr` (`window.flatpickr`) before Basecoat scripts.
- JS: `basecoat-css/basecoat` + `basecoat-css/popover` + `basecoat-css/date-picker` (not included in `basecoat-css/all`).
- Add `data-stay-open` on `.date-picker` to keep the popover open after selection; use two `input[type="date"]` elements for ranges.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Raw unstyled text input without calendar popover or accessible label -->
<input type="text" placeholder="DD/MM/YYYY" />
```
