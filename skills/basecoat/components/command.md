---
name: command
description: Basecoat UI Command component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Command (`command`)

## Overview & Intent
Fast keyboard-driven command palette menu with search filter (`<div class="command">`). For a modal palette, wrap `.command` inside `<dialog class="dialog command-dialog">` and control it with `showModal()`/`close()`.

## Anatomy & DOM Structure
```html
<div id="cmd" class="command" aria-label="Command menu" data-fsm-recipe="command" data-fsm-state="open">
  <header>
    <input type="text" id="cmd-input" aria-label="Search commands" placeholder="Search" autocomplete="off" autocorrect="off" spellcheck="false" aria-autocomplete="list" role="combobox" aria-expanded="true" aria-controls="cmd-menu" />
  </header>
  <div role="menu" id="cmd-menu" aria-orientation="vertical" data-empty="No results">
    <div id="cmd-a" role="menuitem">Open</div>
    <div id="cmd-b" role="menuitem" aria-disabled="true">Unavailable</div>
  </div>
</div>
```

## Variants & Modifiers
Standalone inline `.command` (stays expanded), modal `<dialog class="dialog command-dialog">` wrapping `.command` (`showModal()`/`close()`). Disabled items use `aria-disabled="true"`.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| open | `data-fsm-recipe="command" data-fsm-state="open"` | Standalone expanded palette or opened modal dialog |
| closed | `data-state="closed"` on `<dialog class="dialog command-dialog">` | Modal wrapper before Cmd+K / Escape dismiss |
| active item | `aria-activedescendant` managed by `basecoat-css/command` | Arrow keys / pointer hover |

## `data-icon` Placement
Search icon with `data-icon="inline-start"`.

## Correct HTML Example
```html
<div id="cmd" class="command" aria-label="Command menu" data-fsm-recipe="command" data-fsm-state="open">
  <header>
    <input type="text" id="cmd-input" aria-label="Search commands" placeholder="Search" autocomplete="off" autocorrect="off" spellcheck="false" aria-autocomplete="list" role="combobox" aria-expanded="true" aria-controls="cmd-menu" />
  </header>
  <div role="menu" id="cmd-menu" aria-orientation="vertical" data-empty="No results">
    <div id="cmd-open" role="menuitem">Open</div>
    <div id="cmd-settings" role="menuitem">Settings</div>
  </div>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Non-modal overlay lacking keyboard trap, or listbox/option instead of menu/menuitem -->
<div class="fixed top-20 left-1/2 -translate-x-1/2 bg-white p-4 shadow z-50">Search</div>
```
