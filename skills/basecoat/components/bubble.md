---
name: bubble
description: Basecoat UI Bubble component reference, DOM anatomy, variants, and anti-patterns.
---

# Bubble (`bubble`)

## Overview & Intent
Display conversation message bubbles with start/end alignment, emphasis variants, interactive buttons/links, and reactions.

## Anatomy & DOM Structure
```html
<div class="flex flex-col gap-4">
  <div class="bubble" data-variant="muted">
    <p>I checked the registry output.</p>
    <div role="img" aria-label="Reaction: thumbs up"><span>+1</span></div>
  </div>
  <div class="bubble" data-align="end">
    <p>Thanks, looks clean.</p>
  </div>
</div>
```

## Variants & Modifiers
- `data-variant="primary | secondary | muted | tinted | outline | ghost | destructive"` (`ghost` removes the frame for full-width assistant prose).
- `data-align="end"` aligns outgoing messages to the inline end (column flex container required).
- `.bubble-group` groups closely spaced bubbles from the same sender.
- Reactions child `<div>` supports `data-side="top"` and `data-align="start"`.

## Correct HTML Example
```html
<ol class="bubble-group" role="list" aria-label="Conversation">
  <li class="flex min-w-0 flex-col">
    <p class="sr-only">Assistant:</p>
    <div class="bubble" data-variant="muted"><p>How can I help today?</p></div>
  </li>
  <li class="flex min-w-0 flex-col mt-6">
    <p class="sr-only">You:</p>
    <div class="bubble" data-align="end"><p>Show the diff.</p></div>
  </li>
</ol>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Putting avatars or timestamps inside .bubble instead of using .message -->
<div class="bubble"><img src="/avatar.png" alt="" /><p>Hello</p><time>12:00</time></div>
```
