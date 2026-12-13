---
name: code-block
description: Basecoat UI Code Block component reference, DOM anatomy, JS lifecycle, and anti-patterns.
---

# Code Block (`code-block`)

## Overview & Intent
Display code and terminal output with optional `<header>`, `<footer>`, line numbers, wrapping, and clipboard copy action.

## Anatomy & DOM Structure
```html
<div class="code-block">
  <header>
    <span>Terminal</span>
    <div>
      <button type="button" class="btn" data-variant="ghost" data-size="xs" data-copy>Copy</button>
    </div>
  </header>
  <pre role="region" class="scrollbar" tabindex="0" aria-label="Terminal output"><code>npm run build</code></pre>
</div>
```

## Dependencies & Modifiers
- JS: `basecoat-css/basecoat` + `basecoat-css/code-block` (optional, enables `[data-copy]` clipboard buttons).
- `<pre data-wrap>` wraps long lines; `<pre data-line-numbers>` numbers `<span>`-wrapped lines without polluting copied text.
- `data-size="sm"` for compact blocks (e.g. inside `trace`); `data-variant="destructive"` for error output.

## Correct HTML Example
```html
<div class="code-block" data-size="sm">
  <header>
    <span>config.json</span>
    <div><button type="button" class="btn" data-variant="ghost" data-size="xs" data-copy>Copy</button></div>
  </header>
  <pre role="region" class="scrollbar" tabindex="0" aria-label="Configuration JSON" data-line-numbers><code><span>{</span>
<span>  "ok": true</span>
<span>}</span></code></pre>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Bare pre without tabindex="0", role="region", or aria-label for keyboard scrolling -->
<div class="code-block"><pre><code>npm run build</code></pre></div>
```
