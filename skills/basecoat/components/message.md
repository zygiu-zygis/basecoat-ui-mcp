---
name: message
description: Basecoat UI Message component reference, DOM anatomy, grouping, and anti-patterns.
---

# Message (`message`)

## Overview & Intent
Render a conversation turn inside a list with optional sender label, `.avatar`, `.bubble` or `.bubble-group`, and footer metadata or actions.

## Anatomy & DOM Structure
```html
<ol role="list" aria-label="Conversation" class="flex flex-col gap-6">
  <li class="message">
    <span class="avatar" aria-hidden="true"><span>AI</span></span>
    <div>
      <header>Assistant</header>
      <div class="bubble" data-variant="muted"><p>I checked the logs.</p></div>
      <footer>Just now</footer>
    </div>
  </li>
  <li class="message" data-align="end">
    <div>
      <span class="sr-only">You</span>
      <div class="bubble"><p>Looks good.</p></div>
    </div>
  </li>
</ol>
```

## Variants & Modifiers
- `data-align="end"` on `<li class="message">` for outgoing messages.
- `.message-group` on `<ol>` stacks consecutive messages from the same sender; use `.avatar.invisible` on earlier rows to preserve alignment.
- Combine with `.trace` inside the assistant content wrapper for multi-step AI responses.

## Correct HTML Example
```html
<ol role="list" aria-label="Conversation" class="message-group">
  <li class="message">
    <span class="avatar invisible" aria-hidden="true"></span>
    <div>
      <span class="sr-only">Assistant</span>
      <div class="bubble" data-variant="muted"><p>Step 1 complete.</p></div>
    </div>
  </li>
  <li class="message">
    <span class="avatar" aria-hidden="true"><span>AI</span></span>
    <div>
      <span class="sr-only">Assistant</span>
      <div class="bubble" data-variant="muted"><p>Ready for review.</p></div>
    </div>
  </li>
</ol>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Omitting the content wrapper div or sender identification -->
<li class="message"><div class="bubble"><p>Hello</p></div></li>
```
