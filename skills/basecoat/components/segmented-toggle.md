---
name: segmented-toggle
description: Basecoat UI Segmented Toggle curated pattern reference, DOM anatomy, and anti-patterns.
---

# Segmented Toggle (`segmented-toggle`)

## Overview & Intent
MCP-curated compact segmented control switching between mutually exclusive views or modes using `.button-group` and `aria-pressed` / radio state.

## Anatomy & DOM Structure
```html
<div role="group" aria-label="Timeframe" class="button-group">
  <button type="button" class="btn" data-variant="secondary" data-size="sm" aria-pressed="true">7d</button>
  <button type="button" class="btn" data-variant="outline" data-size="sm" aria-pressed="false">30d</button>
  <button type="button" class="btn" data-variant="outline" data-size="sm" aria-pressed="false">90d</button>
</div>
```

## Correct HTML Example
```html
<div role="group" aria-label="View mode" class="button-group">
  <button type="button" class="btn" data-variant="secondary" data-size="sm" aria-pressed="true">Table</button>
  <button type="button" class="btn" data-variant="outline" data-size="sm" aria-pressed="false">Chart</button>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Separate ungrouped buttons missing role="group" and aria-pressed -->
<div class="flex gap-2"><button>7d</button><button>30d</button></div>
```
