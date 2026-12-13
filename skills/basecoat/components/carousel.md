---
name: carousel
description: Basecoat UI Carousel component reference, DOM anatomy, ul.scrollbar, JS lifecycle, and anti-patterns.
---

# Carousel (`carousel`)

## Overview & Intent
Scrollable list with snap-aligned slides and optional previous/next controls enhanced by `basecoat-css/carousel`.

## Anatomy & DOM Structure
```html
<div class="carousel w-full max-w-xs" role="region" aria-roledescription="carousel" aria-label="Featured items">
  <ul role="list" class="scrollbar gap-4" tabindex="0" aria-label="Slides">
    <li><div class="card p-6"><span class="text-2xl font-semibold">1</span></div></li>
    <li><div class="card p-6"><span class="text-2xl font-semibold">2</span></div></li>
  </ul>
  <button type="button" class="btn" data-variant="outline" data-size="icon-sm" aria-label="Previous slide" hidden>&lt;</button>
  <button type="button" class="btn" data-variant="outline" data-size="icon-sm" aria-label="Next slide" hidden>&gt;</button>
</div>
```

## Variants & Modifiers
- `data-orientation="vertical"` on `.carousel` for vertical slide scrolling.
- JS: `basecoat-css/basecoat` + `basecoat-css/carousel` (reveals `hidden` previous/next buttons and handles keyboard/end-state focus).
- Native touch/trackpad scroll and snap work even without JavaScript.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Carousel without role="region", aria-roledescription="carousel", or ul.scrollbar -->
<div class="overflow-x-scroll flex"><div>Slide 1</div></div>
```
