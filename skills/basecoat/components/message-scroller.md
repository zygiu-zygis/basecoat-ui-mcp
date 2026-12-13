---
name: message-scroller
description: Basecoat UI Message Scroller pattern reference, streaming scroll lock, and anti-patterns.
---

# Message Scroller (`message-scroller`)

## Overview & Intent
Keep a streaming or paginated conversation transcript readable and keyboard-scrollable without fighting the user's scroll position.

## Anatomy & DOM Structure
```html
<div class="scrollbar h-96 overflow-y-auto overscroll-contain flex flex-col gap-4 p-4" tabindex="0" role="log" aria-label="Messages">
  <div class="bubble" data-variant="muted">
    <p>Hello! How can I help today?</p>
  </div>
  <div class="bubble" data-align="end">
    <p>Summarize the release changes.</p>
  </div>
</div>
```

## Streaming Scroll Rule
```js
function appendToken(log, reply, text) {
  const following = log.scrollHeight - log.clientHeight - log.scrollTop <= 2;
  reply.append(text);
  if (following) log.scrollTop = log.scrollHeight;
}
```

## Correct HTML Example
```html
<div class="scrollbar h-96 overflow-y-auto overscroll-contain p-4" tabindex="0" role="log" aria-label="Chat transcript">
  <ol role="list" aria-label="Conversation" class="flex flex-col gap-4">
    <li class="message"><div class="bubble" data-variant="muted"><p>Ready.</p></div></li>
  </ol>
</div>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Missing tabindex="0", role="log", or overscroll-contain on scrollable transcript -->
<div class="h-96 overflow-y-auto"><p>Messages</p></div>
```
