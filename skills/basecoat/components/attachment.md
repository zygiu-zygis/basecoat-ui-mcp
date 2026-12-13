---
name: attachment
description: Basecoat UI Attachment component reference, DOM anatomy, states, and anti-patterns.
---

# Attachment (`attachment`)

## Overview & Intent
Display files, image previews, upload states (`idle`, `uploading`, `processing`, `error`, `done`), and file actions.

## Anatomy & DOM Structure
```html
<div class="attachment" data-state="done">
  <figure aria-hidden="true">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2z"/><path d="M14 2v6h6"/></svg>
  </figure>
  <section>
    <p dir="auto">report.pdf</p>
    <p>PDF - 2.4 MB</p>
  </section>
  <div>
    <button type="button" class="btn" data-variant="ghost" data-size="icon-xs" aria-label="Remove report.pdf">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>
  </div>
</div>
```

## Variants & Modifiers
- `data-orientation="vertical"` for thumbnail previews above labels (use `<ul class="attachment-group">` with `<li class="attachment">`).
- `data-state="idle | uploading | processing | error | done"` (uploading and processing reuse `.shimmer`).

## Correct HTML Example
```html
<ul class="attachment-group" tabindex="0" role="list" aria-label="Attachments">
  <li class="attachment" data-orientation="vertical">
    <figure><img src="/preview.png" alt="Workspace" loading="lazy" /></figure>
    <section>
      <p dir="auto">workspace.png</p>
      <p>PNG - 820 KB</p>
    </section>
  </li>
</ul>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Nesting action buttons inside the full-card anchor or omitting aria-label on icon buttons -->
<div class="attachment"><a href="/file.pdf">report.pdf <button>Remove</button></a></div>
```
