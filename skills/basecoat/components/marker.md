---
name: marker
description: Basecoat UI Marker component reference, DOM anatomy, variants, shimmer, and anti-patterns.
---

# Marker (`marker`)

## Overview & Intent
Display an inline status indicator, bordered activity row, shimmer progress note, or labeled separator.

## Anatomy & DOM Structure
```html
<div class="flex flex-col gap-4">
  <div class="marker" role="status">
    <svg aria-hidden="true" class="animate-spin motion-reduce:animate-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
    <span class="shimmer">Thinking...</span>
  </div>
  <div class="marker" data-variant="separator">
    <span>Conversation compacted</span>
  </div>
</div>
```

## Variants & Modifiers
- Default inline note (`.marker`), `data-variant="separator"` (centered labeled divider), `data-variant="border"` (bordered row).
- Add `.shimmer` on `<span>` for animated highlight (automatically static under `prefers-reduced-motion`).
- Use `<a>` or `<button type="button">` with `.marker` for clickable markers.

## Correct HTML Example
```html
<div class="marker" data-variant="border">
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
  <span>Reviewed 8 related files</span>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Adding role="separator" on labeled separator marker (hides text from screen readers) -->
<div class="marker" data-variant="separator" role="separator"><span>Today</span></div>
```
