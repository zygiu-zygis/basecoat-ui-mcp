---
name: direction
description: Basecoat UI Direction pattern reference, native dir attribute, logical utilities, and anti-patterns.
---

# Direction (`direction`)

## Overview & Intent
Set LTR and RTL text direction using the native `dir` attribute paired with CSS logical utilities (`ps-*`, `pe-*`, `ms-auto`, `text-start`, `text-end`).

## Anatomy & DOM Structure
```html
<section class="card p-6" dir="rtl" lang="ar">
  <header>
    <h2 class="text-lg font-semibold">Sign in</h2>
    <p class="text-sm text-muted-foreground">Enter your email below.</p>
  </header>
  <div class="mt-4 flex items-center justify-between gap-4">
    <span class="ps-2 text-start text-sm">Remember me</span>
    <button type="button" class="btn ms-auto">Continue</button>
  </div>
</section>
```

## Variants & Modifiers
- `dir="rtl"` or `dir="ltr"` on `<html>` or a scoped region container.
- `dir="auto"` on user-generated strings (filenames, chat messages) for per-string bidi resolution.
- `rtl:rotate-180` on directional arrow icons where needed.

## Correct HTML Example
```html
<p dir="auto" class="ps-4 text-start text-sm">User supplied text</p>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Physical left/right utilities that break when dir="rtl" is active -->
<div dir="rtl" class="ml-auto pl-4 text-left">Content</div>
```
