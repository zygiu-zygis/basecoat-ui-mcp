---
name: questionnaire
description: Basecoat UI Questionnaire component reference, DOM anatomy, shortcuts, and anti-patterns.
---

# Questionnaire (`questionnaire`)

## Overview & Intent
Guide someone through a focused single- or multi-step form, one question at a time, with native radio/checkbox choices and optional keyboard shortcut hints.

## Anatomy & DOM Structure
```html
<form class="questionnaire" method="post">
  <fieldset>
    <legend>What should we review?</legend>
    <label><input class="input" type="radio" name="review" value="code" required /><span>Code</span><kbd class="kbd">1</kbd></label>
    <label><input class="input" type="radio" name="review" value="docs" /><span>Documentation</span><kbd class="kbd">2</kbd></label>
  </fieldset>
  <footer><button class="btn ms-auto" type="submit">Submit</button></footer>
</form>
```

## Variants & Modifiers
- Radio choices for single-select; checkbox choices for multi-select; textarea/input for freeform answers.
- Single-question forms submit natively without JavaScript; multi-step flows hide inactive fieldsets and manage step navigation in host scripts.

## Correct HTML Example
```html
<form class="questionnaire" method="post">
  <fieldset>
    <legend>Preferred deploy target?</legend>
    <label><input class="input" type="radio" name="target" value="workers" required /><span>Cloudflare Workers</span></label>
    <label><input class="input" type="radio" name="target" value="node" /><span>Node.js</span></label>
  </fieldset>
  <footer><button class="btn ms-auto" type="submit">Continue</button></footer>
</form>
```

## Incorrect Anti-Pattern HTML Example
```html
<!-- Anti-Pattern: Divs instead of fieldset/legend and unlinked labels -->
<form class="questionnaire"><div>Question?</div><input type="radio" name="q" /> Option</form>
```
