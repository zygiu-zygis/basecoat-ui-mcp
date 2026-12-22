# Basecoat UI Composition Rules

## 1. Group Wrapping
Always wrap grouped controls inside semantic group wrappers:
- `SelectGroup`, `DropdownMenuGroup` and `CommandGroup` are each a `<div role="group">`; none has a class of its own.

## 2. Primitives Over Custom Divs
Do NOT invent custom div structures for common feedback or layout idioms:
- Use `<div role="alert" class="alert">` instead of custom notice divs.
- Use `<div class="empty">` for zero-data states.
- Use `<hr />` instead of custom bordered divider divs.
- Use `<div class="skeleton">` instead of raw gray loading boxes.
- Use `<span class="badge">` instead of custom rounded pill tags.

## 3. Required Modal Titles
Every modal dialog, sheet, or drawer MUST include an accessible title:
- `DialogTitle` with `<h2 id="dialog-title" class="text-lg font-semibold">` linked via `aria-labelledby="dialog-title"`.
- `SheetTitle` and `DrawerTitle` following the same pattern.

## 4. Button Loading State
When a button is loading, pair `data-state="loading"` and `disabled` with an inline spinner:
```html
<button type="submit" class="btn" data-variant="default" data-state="loading" disabled>
  <svg data-icon="inline-start" class="animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
  Saving...
</button>
```

## 5. Avatar Fallback
Always provide an accessible fallback inside `<span class="avatar">`:
```html
<span class="avatar size-10 rounded-full" data-state="fallback">
  <span class="flex size-full items-center justify-center bg-muted text-sm font-medium">JD</span>
</span>
```

## 6. TabsTrigger Inside TabsList
Always place `[role="tab"]` triggers directly inside a `[role="tablist"]` container.
