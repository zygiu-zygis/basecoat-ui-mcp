---
name: alert-dialog
description: Basecoat UI Alert Dialog component reference, DOM anatomy, native dialog, and anti-patterns.
---

# Alert Dialog (`alert-dialog`)

## Overview & Intent
Modal confirmation overlay using native `<dialog class="alert-dialog" role="alertdialog">` that interrupts the user and requires an explicit footer choice.

## Anatomy & DOM Structure
```html
<button type="button" class="btn" data-variant="outline" onclick="document.getElementById('confirm').showModal()">Review action</button>
<dialog id="confirm" class="alert-dialog" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-help">
  <div>
    <header>
      <h2 id="confirm-title">Are you absolutely sure?</h2>
      <p id="confirm-help">This action cannot be undone.</p>
    </header>
    <footer>
      <button type="button" class="btn" data-variant="outline" value="cancel" onclick="this.closest('dialog').close(this.value)">Cancel</button>
      <button type="button" class="btn" value="confirm" onclick="this.closest('dialog').close(this.value)">Continue</button>
    </footer>
  </div>
</dialog>
```

## Variants & Modifiers
- `data-size="sm"` on `<dialog class="alert-dialog">` for compact confirmation dialogs.
- Optional `<figure>` inside `<header>` for an alert icon or media.
- No Basecoat JS required; omit close button and backdrop-click dismiss so destructive confirmations require an explicit footer choice.

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Div overlay with manual high z-index instead of native dialog.showModal() -->
<div class="fixed inset-0 z-50 bg-black/50"><div class="p-6">Are you sure?</div></div>
```
