---
name: trace
description: Basecoat UI Trace component reference, DOM anatomy, disclosures, and anti-patterns.
---

# Trace (`trace`)

## Overview & Intent
Display the chronological steps in an agent's turn with optional status icons, shimmer labels, timing metadata, and expandable native `<details>` output.

## Anatomy & DOM Structure
```html
<ol class="trace" role="list" aria-label="Build activity">
  <li>
    <p class="trace-line">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
      <span>Ran tests</span>
      <small>2s</small>
    </p>
  </li>
  <li>
    <details>
      <summary class="trace-line"><span>Ran build</span><small>1s</small></summary>
      <div><code>Compiled successfully</code></div>
    </details>
  </li>
</ol>
```

## Variants & Modifiers
- `<p class="trace-line">` for static step, `<a class="trace-line">` for source/file link, `<details><summary class="trace-line">...` for collapsible output.
- Pair `.shimmer` on `<span>` with `motion-safe:animate-spin` icon for in-progress steps; use `text-destructive` for errors; nest `<ol class="trace">` for substeps (e.g. sources).

## Correct HTML Example
```html
<ol role="list" aria-label="Agent activity" class="trace">
  <li>
    <details open>
      <summary class="trace-line"><span>Inspected 4 files</span><small>0.4s</small></summary>
      <div><div class="code-block" data-size="sm"><pre role="region" class="scrollbar" tabindex="0" aria-label="Diff"><code>+12 -3</code></pre></div></div>
    </details>
  </li>
</ol>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Div soup with click handlers instead of ol.trace and native details/summary -->
<div class="steps"><div onclick="toggle()">Ran build</div></div>
```
