---
name: dialog
description: Basecoat UI Dialog component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Dialog (`dialog`)

## Overview & Intent
Native HTML5 modal overlay with backdrop blur and escape dismissal.

## Anatomy & DOM Structure
```html
<dialog id="modal-1" class="dialog" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed" aria-labelledby="dlg-title">
  <div>
    <header>
      <h2 id="dlg-title">Dialog Title</h2>
    </header>
    <section>Dialog body content.</section>
    <footer>
      <button type="button" class="btn" data-variant="outline" onclick="this.closest('dialog').close()">Close</button>
    </footer>
  </div>
</dialog>
```
`.dialog` styles its single child as the panel, so wrap the header, body and footer in one `<div>`.

## Variants & Modifiers
Standard modal, max-w-2xl wide modal, fullscreen modal, and `closedby="any"` light-dismiss modal (`command="show-modal" commandfor="<id>"` declarative trigger). Native `<dialog>` provides top-layer modal semantics via `showModal()`; omit redundant `role="dialog"` and `aria-modal="true"`.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | data-state="closed" data-fsm-state="closed" | Initial state |
| open | data-state="open" data-fsm-state="open" | dialog.showModal() called |

## `data-icon` Placement
data-icon on action buttons.

## Correct HTML Example
```html
<dialog id="terms-dlg" class="dialog" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed" aria-labelledby="t-title" aria-describedby="t-help">
  <div>
    <header><h2 id="t-title">Terms</h2><p id="t-help">Please read carefully.</p></header>
    <footer><button type="button" class="btn" data-variant="outline" onclick="this.closest('dialog').close()">Close</button></footer>
  </div>
</dialog>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Fixed div overlay competing with z-index instead of <dialog> -->
<div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
  <div class="bg-white p-6">Modal</div>
</div>
```
