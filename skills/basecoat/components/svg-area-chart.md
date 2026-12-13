---
name: svg-area-chart
description: Basecoat UI SVG Area Chart curated pattern reference, semantic chart tokens, and anti-patterns.
---

# SVG Area Chart (`svg-area-chart`)

## Overview & Intent
MCP-curated zero-dependency inline SVG area chart bound to Basecoat `--chart-1..5` CSS tokens.

## Anatomy & DOM Structure
```html
<figure class="card p-6">
  <figcaption class="text-sm font-medium">Revenue Trend</figcaption>
  <svg viewBox="0 0 320 120" class="mt-4 w-full" role="img" aria-label="Monthly revenue area chart">
    <path d="M0,100 L80,70 L160,80 L240,30 L320,20 L320,120 L0,120 Z" fill="var(--chart-1)" fill-opacity="0.2" />
    <path d="M0,100 L80,70 L160,80 L240,30 L320,20" fill="none" stroke="var(--chart-1)" stroke-width="2" />
  </svg>
</figure>
```

## Rules
- Use `var(--chart-1)` through `var(--chart-5)` for series colors; never hardcode hex colors.
- Provide `role="img"` and descriptive `aria-label` on `<svg>`.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Hardcoded hex stroke and missing accessible aria-label -->
<svg viewBox="0 0 320 120"><path d="M0,100 L320,20" stroke="#3b82f6" /></svg>
```
