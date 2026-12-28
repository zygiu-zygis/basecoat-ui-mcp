// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
// Authored semantic fixtures: default rhythm profiles and structural FSM recipes.
import type {
  AuthoringSemanticsInput,
  AuthoringRhythmProfile,
  AuthoringFsmRecipe,
} from './types.js';

/** Default rhythm profile with semantic spacing, typography, and surface tokens. */
export const DEFAULT_RHYTHM_PROFILE: AuthoringRhythmProfile = {
  schemaVersion: 1,
  id: 'default',
  description: 'Default Basecoat rhythm profile with semantic spacing, typography, and surface tokens.',
  families: [
    {
      id: 'spacing',
      description: 'Semantic spacing tokens for consistent layout rhythm.',
      mappings: [
        {
          id: 'gap-rhythm-sm',
          value: 'gap-2',
          description: 'Label/control relationships, inline icon/text groups, compact actions (0.5rem)',
        },
        {
          id: 'gap-rhythm-md',
          value: 'gap-4',
          description: 'Neighboring fields, rows of related controls, local content groups (1rem)',
        },
        {
          id: 'gap-rhythm-lg',
          value: 'gap-6',
          description: 'Section heading to content or separation of meaningful local groups (1.5rem)',
        },
        {
          id: 'gap-rhythm-xl',
          value: 'gap-12',
          description: 'Major page sections with distinct purposes (3rem)',
        },
      ],
    },
    {
      id: 'typography',
      description: 'Semantic typography tokens for visual hierarchy.',
      mappings: [
        {
          id: 'text-heading-1',
          value: 'text-3xl',
          description: 'Page title (h1) - primary heading',
        },
        {
          id: 'text-heading-2',
          value: 'text-xl',
          description: 'Section title (h2) - major sections',
        },
        {
          id: 'text-body',
          value: 'text-base',
          description: 'Body text - default readable content',
        },
        {
          id: 'text-muted',
          value: 'text-sm',
          description: 'Muted supporting text and metadata',
        },
      ],
    },
    {
      id: 'surfaces',
      description: 'Semantic surface and background tokens.',
      mappings: [
        {
          id: 'bg-surface-primary',
          value: 'bg-background',
          description: 'Page background - base canvas',
        },
        {
          id: 'bg-surface-secondary',
          value: 'bg-card',
          description: 'Card background - elevated content',
        },
      ],
    },
    {
      id: 'borders',
      description: 'Semantic border and divider tokens.',
      mappings: [
        {
          id: 'border-subtle',
          value: 'border-border',
          description: 'Muted border - subtle dividers',
        },
      ],
    },
    {
      id: 'density',
      description: 'Density variants for different contexts.',
      mappings: [
        {
          id: 'p-density-base',
          value: 'p-4',
          description: 'Base padding density for readable content',
        },
        {
          id: 'p-density-compact',
          value: 'p-2',
          description: 'Compact padding density for data-rich content',
        },
      ],
    },
    {
      id: 'layout',
      description: 'Semantic layout containers, tracks, and aspect ratios.',
      mappings: [
        {
          id: 'container-max-w',
          value: 'max-w-7xl',
          description: 'Standard page container max-width',
        },
        {
          id: 'container-prose-max-w',
          value: 'max-w-prose',
          description: 'Readable prose / article container max-width',
        },
        {
          id: 'aspect-video-ratio',
          value: 'aspect-video',
          description: 'Standard 16:9 widescreen video / hero aspect ratio',
        },
      ],
    },
  ],
};

/** Dialog FSM recipe for modal interaction patterns. */
export const DIALOG_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'dialog',
  description: 'Modal dialog FSM recipe for interrupting tasks and confirmations.',
  states: [
    {
      id: 'closed',
      description: 'Dialog is closed and not visible',
      initial: true,
    },
    {
      id: 'opening',
      description: 'Dialog is in the process of opening (animation)',
    },
    {
      id: 'open',
      description: 'Dialog is fully open and interactive',
    },
    {
      id: 'closing',
      description: 'Dialog is in the process of closing (animation)',
    },
  ],
  events: [
    {
      id: 'trigger-open',
      description: 'User action to open the dialog',
    },
    {
      id: 'animation-complete',
      description: 'Opening or closing animation has completed',
    },
    {
      id: 'confirm',
      description: 'User confirms the dialog action',
    },
    {
      id: 'cancel',
      description: 'User cancels or dismisses the dialog',
    },
    {
      id: 'escape-key',
      description: 'User presses Escape key',
    },
    {
      id: 'backdrop-click',
      description: 'User clicks outside the dialog content',
    },
  ],
  guards: [
    {
      id: 'can-close-on-escape',
      description: 'Check if dialog allows closing via Escape key',
    },
    {
      id: 'can-close-on-backdrop',
      description: 'Check if dialog allows closing via backdrop click',
    },
  ],
  actions: [
    {
      id: 'focus-dialog',
      description: 'Set focus to the dialog content',
      metadata: {
        focusTarget: 'first-interactive',
        trapFocus: true,
      },
    },
    {
      id: 'restore-focus',
      description: 'Restore focus to the trigger element',
      metadata: {
        restoreTarget: 'trigger-element',
      },
    },
    {
      id: 'emit-confirm',
      description: 'Emit confirmation event with dialog result',
      metadata: {
        eventType: 'confirm',
      },
    },
    {
      id: 'emit-cancel',
      description: 'Emit cancellation event',
      metadata: {
        eventType: 'cancel',
      },
    },
  ],
  transitions: [
    {
      id: 'start-opening',
      from: 'closed',
      to: 'opening',
      event: 'trigger-open',
      action: 'focus-dialog',
    },
    {
      id: 'finish-opening',
      from: 'opening',
      to: 'open',
      event: 'animation-complete',
    },
    {
      id: 'confirm-and-close',
      from: 'open',
      to: 'closing',
      event: 'confirm',
      action: 'emit-confirm',
    },
    {
      id: 'cancel-and-close',
      from: 'open',
      to: 'closing',
      event: 'cancel',
      action: 'emit-cancel',
    },
    {
      id: 'escape-to-close',
      from: 'open',
      to: 'closing',
      event: 'escape-key',
      guard: 'can-close-on-escape',
      action: 'emit-cancel',
    },
    {
      id: 'backdrop-to-close',
      from: 'open',
      to: 'closing',
      event: 'backdrop-click',
      guard: 'can-close-on-backdrop',
      action: 'emit-cancel',
    },
    {
      id: 'finish-closing',
      from: 'closing',
      to: 'closed',
      event: 'animation-complete',
      action: 'restore-focus',
    },
  ],
};

/** Collapsible navigation FSM recipe for hierarchical menu patterns. */
export const COLLAPSIBLE_NAVIGATION_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'collapsible-navigation',
  description: 'Collapsible navigation FSM recipe for hierarchical menu and disclosure patterns.',
  states: [
    {
      id: 'collapsed',
      description: 'Navigation section is collapsed (content hidden)',
      initial: true,
    },
    {
      id: 'expanding',
      description: 'Navigation section is expanding (animation in progress)',
    },
    {
      id: 'expanded',
      description: 'Navigation section is fully expanded (content visible)',
    },
    {
      id: 'collapsing',
      description: 'Navigation section is collapsing (animation in progress)',
    },
  ],
  events: [
    {
      id: 'toggle',
      description: 'User toggles the navigation section',
    },
    {
      id: 'expand',
      description: 'Explicit expand action',
    },
    {
      id: 'collapse',
      description: 'Explicit collapse action',
    },
    {
      id: 'animation-complete',
      description: 'Expand or collapse animation has completed',
    },
    {
      id: 'focus-child',
      description: 'Focus moves to a child element',
    },
    {
      id: 'blur-all',
      description: 'Focus leaves the entire navigation section',
    },
  ],
  guards: [
    {
      id: 'auto-collapse-on-blur',
      description: 'Check if navigation should auto-collapse when focus leaves',
    },
    {
      id: 'preserve-on-child-focus',
      description: 'Check if navigation should stay expanded when child is focused',
    },
  ],
  actions: [
    {
      id: 'update-aria-expanded',
      description: 'Update aria-expanded attribute',
      metadata: {
        attribute: 'aria-expanded',
        source: 'state',
      },
    },
    {
      id: 'announce-state',
      description: 'Announce state change to screen readers',
      metadata: {
        liveRegion: 'polite',
      },
    },
  ],
  transitions: [
    {
      id: 'toggle-to-expand',
      from: 'collapsed',
      to: 'expanding',
      event: 'toggle',
      action: 'update-aria-expanded',
    },
    {
      id: 'explicit-expand',
      from: 'collapsed',
      to: 'expanding',
      event: 'expand',
      action: 'update-aria-expanded',
    },
    {
      id: 'finish-expanding',
      from: 'expanding',
      to: 'expanded',
      event: 'animation-complete',
      action: 'announce-state',
    },
    {
      id: 'toggle-to-collapse',
      from: 'expanded',
      to: 'collapsing',
      event: 'toggle',
      action: 'update-aria-expanded',
    },
    {
      id: 'explicit-collapse',
      from: 'expanded',
      to: 'collapsing',
      event: 'collapse',
      action: 'update-aria-expanded',
    },
    {
      id: 'auto-collapse',
      from: 'expanded',
      to: 'collapsing',
      event: 'blur-all',
      guard: 'auto-collapse-on-blur',
      action: 'update-aria-expanded',
    },
    {
      id: 'finish-collapsing',
      from: 'collapsing',
      to: 'collapsed',
      event: 'animation-complete',
      action: 'announce-state',
    },
    {
      id: 'maintain-on-child-focus',
      from: 'expanded',
      to: 'expanded',
      event: 'focus-child',
      guard: 'preserve-on-child-focus',
    },
  ],
};

/** Navigation and sidebar disclosure FSM recipe. */
export const NAVIGATION_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'navigation',
  description: 'Navigation and sidebar disclosure FSM recipe for collapsible desktop and mobile drawer navigation.',
  states: [
    {
      id: 'expanded',
      description: 'Navigation is expanded (visible in full sidebar format)',
      initial: true,
    },
    {
      id: 'collapsed',
      description: 'Navigation is collapsed into an icon or compact rail format',
    },
    {
      id: 'mobile-open',
      description: 'Mobile flyout navigation drawer is open with backdrop',
    },
    {
      id: 'mobile-closing',
      description: 'Mobile flyout navigation is in the process of closing',
    },
  ],
  events: [
    {
      id: 'toggle-collapse',
      description: 'Toggle between expanded and collapsed sidebar',
    },
    {
      id: 'open-mobile',
      description: 'Open mobile flyout drawer',
    },
    {
      id: 'close-mobile',
      description: 'Close mobile flyout drawer',
    },
    {
      id: 'animation-complete',
      description: 'Animation finished',
    },
  ],
  guards: [],
  actions: [
    {
      id: 'update-aria-expanded',
      description: 'Update aria-expanded attribute',
      metadata: {
        attribute: 'aria-expanded',
        source: 'state',
      },
    },
  ],
  transitions: [
    {
      id: 'expand-to-collapse',
      from: 'expanded',
      to: 'collapsed',
      event: 'toggle-collapse',
      action: 'update-aria-expanded',
    },
    {
      id: 'collapse-to-expand',
      from: 'collapsed',
      to: 'expanded',
      event: 'toggle-collapse',
      action: 'update-aria-expanded',
    },
    {
      id: 'expand-to-mobile',
      from: 'expanded',
      to: 'mobile-open',
      event: 'open-mobile',
      action: 'update-aria-expanded',
    },
    {
      id: 'collapse-to-mobile',
      from: 'collapsed',
      to: 'mobile-open',
      event: 'open-mobile',
      action: 'update-aria-expanded',
    },
    {
      id: 'mobile-to-closing',
      from: 'mobile-open',
      to: 'mobile-closing',
      event: 'close-mobile',
      action: 'update-aria-expanded',
    },
    {
      id: 'finish-mobile-closing',
      from: 'mobile-closing',
      to: 'expanded',
      event: 'animation-complete',
    },
  ],
};

/** Authentication flow FSM recipe for login, signup, and recovery flows. */
export const AUTH_FLOW_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'auth-flow',
  description: 'Authentication flow FSM recipe for sign-in, sign-up, verification, recovery, and session lifecycle.',
  states: [
    {
      id: 'idle',
      description: 'Auth form is ready for user input',
      initial: true,
    },
    {
      id: 'submitting',
      description: 'Auth request is being processed',
    },
    {
      id: 'authenticated',
      description: 'User has authenticated successfully',
    },
    {
      id: 'error',
      description: 'Authentication or validation error occurred',
    },
    {
      id: 'recovery-requested',
      description: 'Password recovery has been requested',
    },
    {
      id: 'reset-required',
      description: 'Password reset is required',
    },
  ],
  events: [
    {
      id: 'submit',
      description: 'User submits credentials',
    },
    {
      id: 'auth-success',
      description: 'Authentication succeeded',
    },
    {
      id: 'auth-failure',
      description: 'Authentication failed with error',
    },
    {
      id: 'request-recovery',
      description: 'User requested password recovery',
    },
    {
      id: 'request-reset',
      description: 'System requires password reset',
    },
    {
      id: 'retry',
      description: 'User retries after error',
    },
    {
      id: 'sign-out',
      description: 'Session ended',
    },
  ],
  guards: [],
  actions: [
    {
      id: 'record-auth-state',
      description: 'Update authentication state indicator',
      metadata: {
        target: 'auth-container',
      },
    },
  ],
  transitions: [
    {
      id: 'idle-to-submitting',
      from: 'idle',
      to: 'submitting',
      event: 'submit',
      action: 'record-auth-state',
    },
    {
      id: 'submitting-to-authenticated',
      from: 'submitting',
      to: 'authenticated',
      event: 'auth-success',
      action: 'record-auth-state',
    },
    {
      id: 'submitting-to-error',
      from: 'submitting',
      to: 'error',
      event: 'auth-failure',
      action: 'record-auth-state',
    },
    {
      id: 'error-to-idle',
      from: 'error',
      to: 'idle',
      event: 'retry',
    },
    {
      id: 'idle-to-recovery',
      from: 'idle',
      to: 'recovery-requested',
      event: 'request-recovery',
    },
    {
      id: 'recovery-to-idle',
      from: 'recovery-requested',
      to: 'idle',
      event: 'retry',
    },
    {
      id: 'idle-to-reset',
      from: 'idle',
      to: 'reset-required',
      event: 'request-reset',
    },
    {
      id: 'reset-to-idle',
      from: 'reset-required',
      to: 'idle',
      event: 'retry',
    },
    {
      id: 'authenticated-to-idle',
      from: 'authenticated',
      to: 'idle',
      event: 'sign-out',
    },
  ],
};

/** Tabs panel switching FSM recipe. */
export const TABS_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'tabs',
  description: 'Tabs FSM recipe for peer panel switching and keyboard selection.',
  states: [
    {
      id: 'active',
      description: 'A tab is currently selected and its panel is visible',
      initial: true,
    },
    {
      id: 'switching',
      description: 'Tab selection is transitioning or updating panel',
    },
    {
      id: 'inactive',
      description: 'Tabs container is blurred or inactive',
    },
  ],
  events: [
    {
      id: 'select-tab',
      description: 'User selects a tab',
    },
    {
      id: 'tab-switched',
      description: 'Panel update complete',
    },
    {
      id: 'blur',
      description: 'Focus leaves the tabs container',
    },
    {
      id: 'focus',
      description: 'Focus enters the tabs container',
    },
  ],
  guards: [],
  actions: [
    {
      id: 'update-tab-aria',
      description: 'Update aria-selected and hidden attributes',
      metadata: {
        target: 'tab-list',
      },
    },
  ],
  transitions: [
    {
      id: 'active-to-switching',
      from: 'active',
      to: 'switching',
      event: 'select-tab',
      action: 'update-tab-aria',
    },
    {
      id: 'switching-to-active',
      from: 'switching',
      to: 'active',
      event: 'tab-switched',
      action: 'update-tab-aria',
    },
    {
      id: 'active-to-inactive',
      from: 'active',
      to: 'inactive',
      event: 'blur',
    },
    {
      id: 'inactive-to-active',
      from: 'inactive',
      to: 'active',
      event: 'focus',
    },
  ],
};

/** Alert dialog FSM recipe for explicit destructive or confirmation prompts. */
export const ALERT_DIALOG_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'alert-dialog',
  description: 'Alert dialog FSM requiring explicit confirm or cancel action.',
  states: [
    { id: 'closed', description: 'Alert dialog is closed', initial: true },
    { id: 'open', description: 'Alert dialog is open awaiting explicit action' },
    { id: 'confirming', description: 'Async destructive or primary action in flight' },
  ],
  events: [
    { id: 'open-alert', description: 'Trigger opens alert dialog via showModal()' },
    { id: 'confirm', description: 'User confirms action' },
    { id: 'cancel', description: 'User cancels or dismisses alert' },
    { id: 'complete', description: 'Confirmed action finished' },
  ],
  guards: [{ id: 'backdrop-locked', description: 'Backdrop click does not dismiss alert-dialog' }],
  actions: [
    { id: 'focus-cancel', description: 'Focus safe cancel button on open', metadata: { focusTarget: 'cancel-btn', trapFocus: true } },
    { id: 'restore-focus', description: 'Restore focus to trigger', metadata: { restoreTarget: 'trigger-element' } },
  ],
  transitions: [
    { id: 'alert-open', from: 'closed', to: 'open', event: 'open-alert', action: 'focus-cancel' },
    { id: 'alert-confirm', from: 'open', to: 'confirming', event: 'confirm' },
    { id: 'alert-cancel', from: 'open', to: 'closed', event: 'cancel', action: 'restore-focus' },
    { id: 'alert-finish', from: 'confirming', to: 'closed', event: 'complete', action: 'restore-focus' },
  ],
};

/** Drawer FSM recipe for bottom or side slide-over panels. */
export const DRAWER_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'drawer',
  description: 'Drawer FSM recipe for swipeable or slide-over panel surfaces.',
  states: [
    { id: 'closed', description: 'Drawer is closed and inert', initial: true },
    { id: 'open', description: 'Drawer is open and interactive' },
    { id: 'dragging', description: 'Drawer is being dragged toward dismiss threshold' },
  ],
  events: [
    { id: 'open-drawer', description: 'Open drawer panel' },
    { id: 'drag-start', description: 'Pointer drag started on handle' },
    { id: 'drag-cancel', description: 'Pointer released above snap threshold' },
    { id: 'close-drawer', description: 'Dismiss drawer via backdrop, Escape, or drag' },
  ],
  guards: [{ id: 'past-dismiss-threshold', description: 'Drag distance exceeds dismiss threshold' }],
  actions: [
    { id: 'sync-aria-hidden', description: 'Toggle aria-hidden and inert on drawer', metadata: { attribute: 'aria-hidden' } },
  ],
  transitions: [
    { id: 'drawer-open', from: 'closed', to: 'open', event: 'open-drawer', action: 'sync-aria-hidden' },
    { id: 'drawer-drag', from: 'open', to: 'dragging', event: 'drag-start' },
    { id: 'drawer-snap-back', from: 'dragging', to: 'open', event: 'drag-cancel' },
    { id: 'drawer-drag-close', from: 'dragging', to: 'closed', event: 'close-drawer', guard: 'past-dismiss-threshold', action: 'sync-aria-hidden' },
    { id: 'drawer-close', from: 'open', to: 'closed', event: 'close-drawer', action: 'sync-aria-hidden' },
  ],
};

/** Sheet FSM recipe for Basecoat 1.5.2 edge-anchored dialog panels. */
export const SHEET_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'sheet',
  description: 'Sheet FSM recipe for side-anchored dialog.sheet panels (top, right, bottom, left).',
  states: [
    { id: 'closed', description: 'Sheet dialog is closed', initial: true },
    { id: 'open', description: 'Sheet dialog is open via showModal()' },
  ],
  events: [
    { id: 'open-sheet', description: 'Invoke dialog.showModal() on .sheet' },
    { id: 'close-sheet', description: 'Close sheet via button, backdrop, or Escape' },
  ],
  guards: [{ id: 'has-valid-side', description: 'Check data-side is top, right, bottom, or left' }],
  actions: [
    { id: 'sync-sheet-state', description: 'Update data-state and return focus to trigger', metadata: { attribute: 'data-state', controller: 'basecoat-css/drawer' } },
  ],
  transitions: [
    { id: 'sheet-open', from: 'closed', to: 'open', event: 'open-sheet', guard: 'has-valid-side', action: 'sync-sheet-state' },
    { id: 'sheet-close', from: 'open', to: 'closed', event: 'close-sheet', action: 'sync-sheet-state' },
  ],
};

/** Dropdown menu FSM recipe for button-triggered action menus. */
export const DROPDOWN_MENU_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'dropdown-menu',
  description: 'Dropdown menu FSM for trigger aria-expanded and roving menuitem focus.',
  states: [
    { id: 'closed', description: 'Menu popover is hidden (aria-expanded=false)', initial: true },
    { id: 'open', description: 'Menu popover is visible with active item tracking' },
  ],
  events: [
    { id: 'toggle', description: 'Click trigger to toggle menu' },
    { id: 'arrow-open', description: 'ArrowDown or Enter opens menu and focuses first item' },
    { id: 'select-item', description: 'Activate menuitem and close menu' },
    { id: 'dismiss', description: 'Escape or outside click closes menu' },
  ],
  guards: [{ id: 'item-not-disabled', description: 'Menuitem is not aria-disabled=true' }],
  actions: [
    { id: 'sync-menu-aria', description: 'Sync aria-expanded and aria-hidden on popover', metadata: { attribute: 'aria-expanded', controller: 'basecoat-css/dropdown-menu' } },
  ],
  transitions: [
    { id: 'menu-toggle-open', from: 'closed', to: 'open', event: 'toggle', action: 'sync-menu-aria' },
    { id: 'menu-arrow-open', from: 'closed', to: 'open', event: 'arrow-open', action: 'sync-menu-aria' },
    { id: 'menu-toggle-close', from: 'open', to: 'closed', event: 'toggle', action: 'sync-menu-aria' },
    { id: 'menu-select', from: 'open', to: 'closed', event: 'select-item', guard: 'item-not-disabled', action: 'sync-menu-aria' },
    { id: 'menu-dismiss', from: 'open', to: 'closed', event: 'dismiss', action: 'sync-menu-aria' },
  ],
};

/** Popover FSM recipe for floating anchored content surfaces. */
export const POPOVER_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'popover',
  description: 'Popover FSM recipe for trigger-anchored floating surfaces.',
  states: [
    { id: 'closed', description: 'Popover is hidden (aria-hidden=true)', initial: true },
    { id: 'open', description: 'Popover is open and positioned via data-side/data-align' },
  ],
  events: [
    { id: 'toggle', description: 'Toggle popover visibility' },
    { id: 'dismiss', description: 'Close on Escape, outside click, or basecoat:popover event' },
  ],
  guards: [],
  actions: [
    { id: 'sync-popover', description: 'Update aria-expanded and aria-hidden', metadata: { attribute: 'aria-expanded', controller: 'basecoat-css/popover' } },
  ],
  transitions: [
    { id: 'popover-open', from: 'closed', to: 'open', event: 'toggle', action: 'sync-popover' },
    { id: 'popover-close', from: 'open', to: 'closed', event: 'toggle', action: 'sync-popover' },
    { id: 'popover-dismiss', from: 'open', to: 'closed', event: 'dismiss', action: 'sync-popover' },
  ],
};

/** Select FSM recipe for custom single-value listbox selection. */
export const SELECT_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'select',
  description: 'Select FSM recipe for custom listbox option selection and hidden input sync.',
  states: [
    { id: 'closed', description: 'Listbox popup is closed', initial: true },
    { id: 'open', description: 'Listbox popup is open for keyboard/pointer selection' },
  ],
  events: [
    { id: 'toggle', description: 'Open or close listbox popup' },
    { id: 'select-option', description: 'Commit option value and close popup' },
    { id: 'dismiss', description: 'Escape or outside click cancels selection' },
  ],
  guards: [{ id: 'option-enabled', description: 'Option does not have aria-disabled=true' }],
  actions: [
    { id: 'commit-value', description: 'Update hidden input value and emit change event', metadata: { controller: 'basecoat-css/select' } },
  ],
  transitions: [
    { id: 'select-open', from: 'closed', to: 'open', event: 'toggle' },
    { id: 'select-close', from: 'open', to: 'closed', event: 'toggle' },
    { id: 'select-commit', from: 'open', to: 'closed', event: 'select-option', guard: 'option-enabled', action: 'commit-value' },
    { id: 'select-dismiss', from: 'open', to: 'closed', event: 'dismiss' },
  ],
};

/** Combobox FSM recipe for searchable filterable option selection. */
export const COMBOBOX_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'combobox',
  description: 'Combobox FSM recipe for filterable search input and option selection.',
  states: [
    { id: 'closed', description: 'Combobox popover is closed', initial: true },
    { id: 'filtering', description: 'Combobox popover is open with live query filtering' },
    { id: 'empty', description: 'No options match current filter query' },
  ],
  events: [
    { id: 'open', description: 'Open combobox and focus search input' },
    { id: 'filter-match', description: 'Filter query matches at least one option' },
    { id: 'filter-empty', description: 'Filter query matches zero options' },
    { id: 'select-option', description: 'Select matched option and close' },
    { id: 'dismiss', description: 'Close combobox without changing value' },
  ],
  guards: [],
  actions: [
    { id: 'sync-combobox', description: 'Filter listbox options and sync hidden input', metadata: { controller: 'basecoat-css/combobox' } },
  ],
  transitions: [
    { id: 'combobox-open', from: 'closed', to: 'filtering', event: 'open', action: 'sync-combobox' },
    { id: 'combobox-no-results', from: 'filtering', to: 'empty', event: 'filter-empty', action: 'sync-combobox' },
    { id: 'combobox-has-results', from: 'empty', to: 'filtering', event: 'filter-match', action: 'sync-combobox' },
    { id: 'combobox-select', from: 'filtering', to: 'closed', event: 'select-option', action: 'sync-combobox' },
    { id: 'combobox-dismiss-filtering', from: 'filtering', to: 'closed', event: 'dismiss' },
    { id: 'combobox-dismiss-empty', from: 'empty', to: 'closed', event: 'dismiss' },
  ],
};

/** Command palette FSM recipe for keyboard-driven command menus. */
export const COMMAND_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'command',
  description: 'Command palette FSM recipe for Ctrl/Cmd+K shortcut and filtered execution.',
  states: [
    { id: 'closed', description: 'Command dialog is closed', initial: true },
    { id: 'open', description: 'Command palette is open and filtering commands' },
    { id: 'executing', description: 'Selected command action is executing' },
  ],
  events: [
    { id: 'shortcut-open', description: 'User presses Ctrl/Cmd+K or clicks trigger' },
    { id: 'run-command', description: 'User activates a command item' },
    { id: 'complete', description: 'Command execution finished' },
    { id: 'dismiss', description: 'User presses Escape or clicks backdrop' },
  ],
  guards: [{ id: 'item-enabled', description: 'Command item is enabled and visible' }],
  actions: [
    { id: 'focus-search', description: 'Focus command search input and highlight first result', metadata: { controller: 'basecoat-css/command' } },
  ],
  transitions: [
    { id: 'command-open', from: 'closed', to: 'open', event: 'shortcut-open', action: 'focus-search' },
    { id: 'command-run', from: 'open', to: 'executing', event: 'run-command', guard: 'item-enabled' },
    { id: 'command-done', from: 'executing', to: 'closed', event: 'complete' },
    { id: 'command-dismiss', from: 'open', to: 'closed', event: 'dismiss' },
  ],
};

/** Toast notification FSM recipe for transient status queues. */
export const TOAST_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'toast',
  description: 'Toast notification FSM recipe for basecoat:toast events and auto-dismiss.',
  states: [
    { id: 'idle', description: 'Toaster queue has no visible toast', initial: true },
    { id: 'visible', description: 'Toast is displayed with active dismiss timer' },
    { id: 'paused', description: 'Toast timer paused on pointer hover or focus' },
  ],
  events: [
    { id: 'enqueue', description: 'basecoat:toast custom event dispatched' },
    { id: 'pause', description: 'Pointer enters or focuses toast' },
    { id: 'resume', description: 'Pointer leaves or blurs toast' },
    { id: 'dismiss', description: 'Timer expires or user clicks close/cancel' },
  ],
  guards: [],
  actions: [
    { id: 'announce-toast', description: 'Render toast inside aria-live region', metadata: { controller: 'basecoat-css/toast', liveRegion: 'polite' } },
  ],
  transitions: [
    { id: 'toast-show', from: 'idle', to: 'visible', event: 'enqueue', action: 'announce-toast' },
    { id: 'toast-pause', from: 'visible', to: 'paused', event: 'pause' },
    { id: 'toast-resume', from: 'paused', to: 'visible', event: 'resume' },
    { id: 'toast-dismiss', from: 'visible', to: 'idle', event: 'dismiss' },
    { id: 'toast-dismiss-paused', from: 'paused', to: 'idle', event: 'dismiss' },
  ],
};

/** Accordion FSM recipe for single- or multi-item disclosure groups. */
export const ACCORDION_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'accordion',
  description: 'Accordion FSM recipe for native details/summary disclosure groups.',
  states: [
    { id: 'collapsed', description: 'Accordion item is closed', initial: true },
    { id: 'expanded', description: 'Accordion item details[open] is expanded' },
  ],
  events: [
    { id: 'expand', description: 'Summary clicked to open item' },
    { id: 'collapse', description: 'Summary clicked or sibling opened to close item' },
  ],
  guards: [{ id: 'single-open-mode', description: 'Close sibling details in single-open accordion' }],
  actions: [
    { id: 'sync-details', description: 'Synchronize details[open] attribute', metadata: { controller: 'basecoat-css/accordion' } },
  ],
  transitions: [
    { id: 'accordion-expand', from: 'collapsed', to: 'expanded', event: 'expand', guard: 'single-open-mode', action: 'sync-details' },
    { id: 'accordion-collapse', from: 'expanded', to: 'collapsed', event: 'collapse', action: 'sync-details' },
  ],
};

/** Slider / range FSM recipe for continuous numeric input tracking. */
export const SLIDER_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'slider',
  description: 'Slider FSM recipe for range input CSS --slider-value tracking.',
  states: [
    { id: 'idle', description: 'Range input at rest with synced --slider-value', initial: true },
    { id: 'scrubbing', description: 'User dragging thumb or stepping via keyboard' },
    { id: 'disabled', description: 'Range input disabled and non-interactive' },
  ],
  events: [
    { id: 'input-start', description: 'Pointer or keyboard interaction begins' },
    { id: 'input-commit', description: 'Value committed on pointerup/change' },
    { id: 'disable', description: 'Disable range control' },
    { id: 'enable', description: 'Re-enable range control' },
  ],
  guards: [],
  actions: [
    { id: 'update-slider-var', description: 'Update --slider-value CSS custom property', metadata: { controller: 'basecoat-css/range', cssVar: '--slider-value' } },
  ],
  transitions: [
    { id: 'slider-scrub', from: 'idle', to: 'scrubbing', event: 'input-start', action: 'update-slider-var' },
    { id: 'slider-commit', from: 'scrubbing', to: 'idle', event: 'input-commit', action: 'update-slider-var' },
    { id: 'slider-disable', from: 'idle', to: 'disabled', event: 'disable' },
    { id: 'slider-enable', from: 'disabled', to: 'idle', event: 'enable' },
  ],
};

/** Carousel FSM recipe for Basecoat 1.5.2 scroll-snap track and buttons. */
export const CAROUSEL_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'carousel',
  description: 'Carousel FSM recipe for scroll-snap ul.scrollbar and prev/next controls.',
  states: [
    { id: 'at-start', description: 'At first slide; previous button disabled', initial: true },
    { id: 'scrolling', description: 'Between first and last slides; both controls enabled' },
    { id: 'at-end', description: 'At last slide; next button disabled' },
  ],
  events: [
    { id: 'next', description: 'Advance to next slide' },
    { id: 'prev', description: 'Return to previous slide' },
    { id: 'reach-end', description: 'Scroll reaches end boundary' },
    { id: 'reach-start', description: 'Scroll returns to start boundary' },
  ],
  guards: [{ id: 'not-at-boundary', description: 'Track has remaining scroll offset in direction' }],
  actions: [
    { id: 'sync-nav-buttons', description: 'Update prev/next disabled state and keyboard bounds', metadata: { controller: 'basecoat-css/carousel' } },
  ],
  transitions: [
    { id: 'carousel-next-from-start', from: 'at-start', to: 'scrolling', event: 'next', guard: 'not-at-boundary', action: 'sync-nav-buttons' },
    { id: 'carousel-to-end', from: 'scrolling', to: 'at-end', event: 'reach-end', action: 'sync-nav-buttons' },
    { id: 'carousel-prev-from-end', from: 'at-end', to: 'scrolling', event: 'prev', guard: 'not-at-boundary', action: 'sync-nav-buttons' },
    { id: 'carousel-to-start', from: 'scrolling', to: 'at-start', event: 'reach-start', action: 'sync-nav-buttons' },
  ],
};

/** Context menu FSM recipe for right-click pointer-anchored menus. */
export const CONTEXT_MENU_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'context-menu',
  description: 'Context menu FSM recipe for pointer-positioned right-click menus.',
  states: [
    { id: 'closed', description: 'Context menu is hidden', initial: true },
    { id: 'open', description: 'Context menu is open at pointer coordinates' },
  ],
  events: [
    { id: 'contextmenu', description: 'User triggers contextmenu on target region' },
    { id: 'select-item', description: 'User activates a menuitem' },
    { id: 'dismiss', description: 'Escape or outside click closes menu' },
  ],
  guards: [{ id: 'within-viewport', description: 'Clamp menu coordinates to viewport bounds' }],
  actions: [
    { id: 'position-at-pointer', description: 'Position menu at pointer x/y and focus menu', metadata: { controller: 'basecoat-css/dropdown-menu' } },
  ],
  transitions: [
    { id: 'ctx-open', from: 'closed', to: 'open', event: 'contextmenu', guard: 'within-viewport', action: 'position-at-pointer' },
    { id: 'ctx-select', from: 'open', to: 'closed', event: 'select-item' },
    { id: 'ctx-dismiss', from: 'open', to: 'closed', event: 'dismiss' },
  ],
};

/** Menubar FSM recipe for horizontal desktop application menus. */
export const MENUBAR_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'menubar',
  description: 'Menubar FSM recipe for horizontal top-level menus with arrow switching.',
  states: [
    { id: 'idle', description: 'No menubar menu is open', initial: true },
    { id: 'open', description: 'Active top-level menu is open with roving arrow nav' },
  ],
  events: [
    { id: 'open-menu', description: 'Open clicked or focused menubar item' },
    { id: 'switch-menu', description: 'ArrowLeft/Right or hover switches active menu' },
    { id: 'dismiss', description: 'Escape, outside click, or item activation closes' },
  ],
  guards: [],
  actions: [
    { id: 'sync-menubar-focus', description: 'Update roving tabindex and aria-expanded', metadata: { role: 'menubar' } },
  ],
  transitions: [
    { id: 'menubar-open', from: 'idle', to: 'open', event: 'open-menu', action: 'sync-menubar-focus' },
    { id: 'menubar-switch', from: 'open', to: 'open', event: 'switch-menu', action: 'sync-menubar-focus' },
    { id: 'menubar-close', from: 'open', to: 'idle', event: 'dismiss', action: 'sync-menubar-focus' },
  ],
};

/** Navigation menu FSM recipe for top-bar mega-menu disclosures. */
export const NAVIGATION_MENU_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'navigation-menu',
  description: 'Navigation menu FSM recipe for top-level site links and dropdown panels.',
  states: [
    { id: 'idle', description: 'All navigation panels closed', initial: true },
    { id: 'panel-open', description: 'One navigation viewport panel is open' },
  ],
  events: [
    { id: 'activate-trigger', description: 'Hover or click opens navigation panel' },
    { id: 'switch-trigger', description: 'Move between peer navigation triggers' },
    { id: 'close', description: 'Leave nav area or press Escape' },
  ],
  guards: [],
  actions: [
    { id: 'sync-nav-panel', description: 'Toggle panel visibility and aria-expanded', metadata: { attribute: 'aria-expanded' } },
  ],
  transitions: [
    { id: 'navmenu-open', from: 'idle', to: 'panel-open', event: 'activate-trigger', action: 'sync-nav-panel' },
    { id: 'navmenu-switch', from: 'panel-open', to: 'panel-open', event: 'switch-trigger', action: 'sync-nav-panel' },
    { id: 'navmenu-close', from: 'panel-open', to: 'idle', event: 'close', action: 'sync-nav-panel' },
  ],
};

/** Resizable FSM recipe for split-pane handle drag and keyboard resize. */
export const RESIZABLE_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'resizable',
  description: 'Resizable split-pane FSM for pointer drag, arrow-key ratio adjustment, and group.refresh() after dynamic separator or ARIA updates.',
  states: [
    { id: 'idle', description: 'Panels settled at current split percentage', initial: true },
    { id: 'resizing', description: 'Handle actively dragged or stepped via keyboard' },
  ],
  events: [
    { id: 'drag-start', description: 'Pointer down or focus + arrow key on handle' },
    { id: 'drag-end', description: 'Pointer released or resize step completed' },
  ],
  guards: [{ id: 'within-min-max', description: 'Pane percentage stays within min/max bounds' }],
  actions: [
    { id: 'update-aria-valuenow', description: 'Update pane flex-basis and separator aria-valuenow', metadata: { attribute: 'aria-valuenow' } },
  ],
  transitions: [
    { id: 'resize-start', from: 'idle', to: 'resizing', event: 'drag-start', guard: 'within-min-max', action: 'update-aria-valuenow' },
    { id: 'resize-end', from: 'resizing', to: 'idle', event: 'drag-end', action: 'update-aria-valuenow' },
  ],
};

/** Input OTP FSM recipe for segmented one-time verification code slots. */
export const INPUT_OTP_FSM_RECIPE: AuthoringFsmRecipe = {
  schemaVersion: 1,
  id: 'input-otp',
  description: 'Input OTP FSM recipe for auto-advance, paste fill, and backspace navigation.',
  states: [
    { id: 'empty', description: 'All OTP slots empty; first slot ready', initial: true },
    { id: 'entering', description: 'Partial digits entered with active slot focus' },
    { id: 'complete', description: 'All OTP slots filled and ready for verification' },
  ],
  events: [
    { id: 'digit-enter', description: 'Digit entered; advance focus to next slot' },
    { id: 'paste-code', description: 'Full verification code pasted across slots' },
    { id: 'backspace', description: 'Clear current slot or step back to previous slot' },
    { id: 'reset', description: 'Clear all OTP slots' },
  ],
  guards: [{ id: 'is-valid-char', description: 'Input matches allowed digit or alphanumeric pattern' }],
  actions: [
    { id: 'advance-otp-focus', description: 'Move focus to next/previous slot and sync hidden value', metadata: { inputMode: 'numeric' } },
  ],
  transitions: [
    { id: 'otp-start', from: 'empty', to: 'entering', event: 'digit-enter', guard: 'is-valid-char', action: 'advance-otp-focus' },
    { id: 'otp-paste-empty', from: 'empty', to: 'complete', event: 'paste-code', guard: 'is-valid-char', action: 'advance-otp-focus' },
    { id: 'otp-paste-entering', from: 'entering', to: 'complete', event: 'paste-code', guard: 'is-valid-char', action: 'advance-otp-focus' },
    { id: 'otp-back-to-empty', from: 'entering', to: 'empty', event: 'reset', action: 'advance-otp-focus' },
    { id: 'otp-edit-complete', from: 'complete', to: 'entering', event: 'backspace', action: 'advance-otp-focus' },
    { id: 'otp-clear-complete', from: 'complete', to: 'empty', event: 'reset', action: 'advance-otp-focus' },
  ],
};

/** Complete authored semantics input with default fixtures. */
export const DEFAULT_SEMANTICS_INPUT: AuthoringSemanticsInput = {
  schemaVersion: 1,
  rhythmProfiles: [DEFAULT_RHYTHM_PROFILE],
  fsmRecipes: [
    DIALOG_FSM_RECIPE,
    ALERT_DIALOG_FSM_RECIPE,
    DRAWER_FSM_RECIPE,
    SHEET_FSM_RECIPE,
    COLLAPSIBLE_NAVIGATION_FSM_RECIPE,
    NAVIGATION_FSM_RECIPE,
    AUTH_FLOW_FSM_RECIPE,
    TABS_FSM_RECIPE,
    DROPDOWN_MENU_FSM_RECIPE,
    POPOVER_FSM_RECIPE,
    SELECT_FSM_RECIPE,
    COMBOBOX_FSM_RECIPE,
    COMMAND_FSM_RECIPE,
    TOAST_FSM_RECIPE,
    ACCORDION_FSM_RECIPE,
    SLIDER_FSM_RECIPE,
    CAROUSEL_FSM_RECIPE,
    CONTEXT_MENU_FSM_RECIPE,
    MENUBAR_FSM_RECIPE,
    NAVIGATION_MENU_FSM_RECIPE,
    RESIZABLE_FSM_RECIPE,
    INPUT_OTP_FSM_RECIPE,
  ],
};