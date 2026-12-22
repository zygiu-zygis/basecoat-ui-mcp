---
name: combobox
description: Basecoat UI Combobox component reference, DOM anatomy, FSM states, and anti-patterns.
---

# Combobox (`combobox`)

## Overview & Intent
Accessible autocomplete input with filtered dropdown suggestions list.

## Anatomy & DOM Structure
```html
<div id="c" class="combobox">
  <input type="text" role="combobox" aria-label="Choice" placeholder="Choose" autocomplete="off" autocorrect="off" spellcheck="false" aria-autocomplete="list" aria-expanded="false" aria-controls="c-l" />
  <div id="c-p" data-popover aria-hidden="true">
    <div role="listbox" id="c-l" aria-label="Choices" aria-orientation="vertical" data-empty="No matches">
      <div id="c-a" role="option" data-value="a">Alpha</div>
      <div id="c-b" role="option" data-value="b" aria-disabled="true">Beta</div>
    </div>
  </div>
  <input type="hidden" name="choice" value="" />
</div>
```

## Variants & Modifiers
Single select combobox, multi-tag combobox.

## FSM `data-*` / `aria-*` State Matrix
| State | Contract | Trigger |
|---|---|---|
| closed | aria-expanded="false", [data-popover] aria-hidden="true" | Initial state |
| open | aria-expanded="true", [data-popover] aria-hidden="false" | Input focused / typing |

## `data-icon` Placement
data-icon="inline-end" on chevron or clear button.

## Correct HTML Example
```html
<div id="c" class="combobox">
  <input type="text" role="combobox" aria-label="Choice" placeholder="Choose" autocomplete="off" autocorrect="off" spellcheck="false" aria-autocomplete="list" aria-expanded="false" aria-controls="c-l" />
  <div id="c-p" data-popover aria-hidden="true">
    <div role="listbox" id="c-l" aria-label="Choices" aria-orientation="vertical" data-empty="No matches">
      <div id="c-a" role="option" data-value="a">Alpha</div>
      <div id="c-b" role="option" data-value="b" aria-disabled="true">Beta</div>
    </div>
  </div>
  <input type="hidden" name="choice" value="" />
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Text input without role="combobox" or aria-expanded -->
<input type="text" placeholder="Search..." />
<div class="absolute bg-white border">Results</div>
```
