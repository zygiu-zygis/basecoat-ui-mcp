// Copyright Žygimantas Jasiulionis / Intellmedia.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import {
  extractTopLevelClassBranches,
  parseHtmlWithDiagnostics,
  scriptImports,
  type HtmlNode,
} from './html.js';
import { registry } from '../registry/index.js';
import { defaultSemanticsStore } from '../semantics/index.js';
import type { Id } from '../semantics/types.js';

interface ProjectDiscoveryCacheEntry {
  expiresAt: number;
  classes: Set<string>;
  stringConsts: Map<string, string>;
  classBranches: Map<string, string[]>;
}

const PROJECT_CSS_CACHE = new Map<string, ProjectDiscoveryCacheEntry>();
const PROJECT_CSS_CACHE_TTL_MS = 5000;
const PROJECT_CSS_SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git']);

function collectFilesByExtension(
  dirPath: string,
  depth: number,
  maxDepth: number,
  exts: readonly string[],
  maxFiles: number,
  collected: string[],
): void {
  if (collected.length >= maxFiles || !existsSync(dirPath)) return;
  let entries;
  try {
    entries = readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (collected.length >= maxFiles) break;
    if (entry.isDirectory()) {
      if (depth < maxDepth && !PROJECT_CSS_SKIP_DIRS.has(entry.name)) {
        collectFilesByExtension(join(dirPath, entry.name), depth + 1, maxDepth, exts, maxFiles, collected);
      }
    } else if (entry.isFile() && exts.some(ext => entry.name.endsWith(ext))) {
      collected.push(join(dirPath, entry.name));
    }
  }
}

function addDomHookClasses(source: string, classes: Set<string>): void {
  for (const match of source.matchAll(/(?:querySelector(?:All)?|closest)\(\s*['"`]([^'"`]+)['"`]/g)) {
    for (const clsMatch of match[1]!.matchAll(/\.([a-z][a-z0-9_-]+)/g)) {
      classes.add(clsMatch[1]!);
    }
  }
  for (const match of source.matchAll(/classList\.(?:add|remove|toggle|contains)\(\s*['"`]([a-z][a-z0-9_-]+)/g)) {
    classes.add(match[1]!);
  }
  for (const match of source.matchAll(/\.className\s*=\s*['"]([^'"]+)['"]/g)) {
    for (const token of match[1]!.split(/\s+/)) {
      if (/^[a-z][a-z0-9_-]+$/.test(token)) classes.add(token);
    }
  }
}

function buildProjectCache(projectRoot?: string): ProjectDiscoveryCacheEntry | null {
  if (!projectRoot) return null;
  const resolved = resolve(projectRoot);
  let rootAbs = resolved;
  try {
    if (existsSync(resolved)) rootAbs = realpathSync(resolved);
  } catch {
    rootAbs = resolved;
  }
  const now = Date.now();
  const cached = PROJECT_CSS_CACHE.get(rootAbs);
  if (cached && cached.expiresAt > now) {
    return cached;
  }
  // A start directory may be, or sit under, a link that leaves the project.
  const collect = (relDir: string, maxDepth: number, exts: readonly string[], maxFiles: number, collected: string[]) => {
    const dirPath = join(rootAbs, relDir);
    try {
      if (!realpathSync(dirPath).startsWith(join(rootAbs, sep))) return;
    } catch {
      return;
    }
    collectFilesByExtension(dirPath, 0, maxDepth, exts, maxFiles, collected);
  };
  const cssFiles: string[] = [];
  for (const relDir of ['src/styles', 'apps/web/src/styles', 'styles', 'assets', 'css', 'app', 'src']) {
    if (cssFiles.length >= 16) break;
    collect(relDir, 1, ['.css'], 16, cssFiles);
  }
  for (const relDir of ['theme', 'themes']) {
    if (cssFiles.length >= 16) break;
    collect(relDir, 2, ['.css'], 16, cssFiles);
  }
  if (cssFiles.length < 16) {
    collectFilesByExtension(rootAbs, 0, 2, ['.css'], 16, cssFiles);
  }
  const uniqueCssFiles = [...new Set(cssFiles)];
  const classes = new Set<string>();
  const stringConsts = new Map<string, string>();
  const classBranches = new Map<string, string[]>();
  for (const file of uniqueCssFiles) {
    try {
      const st = statSync(file);
      if (st.size > 262_144) continue;
      const css = readFileSync(file, 'utf8');
      for (const match of css.matchAll(/\.([a-z][a-z0-9_-]*)\b/g)) {
        classes.add(match[1]!);
      }
    } catch {
      // Ignore unreadable files
    }
  }

  const astroFiles: string[] = [];
  for (const relDir of [
    'src/layouts',
    'apps/web/src/layouts',
    'src/components',
    'apps/web/src/components',
    'src/pages',
    'apps/web/src/pages',
  ]) {
    if (astroFiles.length >= 120) break;
    collect(relDir, 2, ['.astro'], 120, astroFiles);
  }
  for (const file of astroFiles) {
    try {
      const st = statSync(file);
      if (st.size > 262_144) continue;
      const src = readFileSync(file, 'utf8');
      // Split on the closer: a lazy open-to-close regex is quadratic on unclosed "<style " openers.
      for (const part of src.split(/<\/style>/i).slice(0, -1)) {
        const open = part.search(/<style\b/i);
        const openEnd = open < 0 ? -1 : part.indexOf('>', open);
        if (openEnd < 0) continue;
        for (const match of part.slice(openEnd + 1).matchAll(/\.([a-z][a-z0-9_-]*)\b/g)) {
          classes.add(match[1]!);
        }
      }
      addDomHookClasses(src, classes);
    } catch {
      // Ignore unreadable files
    }
  }

  const scriptFiles: string[] = [];
  for (const relDir of [
    'src/lib',
    'apps/web/src/lib',
    'src/scripts',
    'apps/web/src/scripts',
    'src/components',
    'apps/web/src/components',
  ]) {
    if (scriptFiles.length >= 80) break;
    collect(relDir, 2, ['.ts', '.js', '.mjs'], 80, scriptFiles);
  }
  for (const file of scriptFiles) {
    try {
      const st = statSync(file);
      if (st.size > 131_072) continue;
      const src = readFileSync(file, 'utf8');
      addDomHookClasses(src, classes);
      for (const [k, branches] of extractTopLevelClassBranches(src, classBranches, true)) {
        classBranches.set(k, branches);
        if (branches.length === 1) stringConsts.set(k, branches[0]!);
      }
    } catch {
      // Ignore unreadable files
    }
  }

  const entry: ProjectDiscoveryCacheEntry = { expiresAt: now + PROJECT_CSS_CACHE_TTL_MS, classes, stringConsts, classBranches };
  PROJECT_CSS_CACHE.set(rootAbs, entry);
  return entry;
}

/** Auto-discover custom project CSS classes, layout <style> rules, and TS/JS DOM selector hooks under projectRoot (cached 5s). */
export function discoverProjectCssClasses(projectRoot?: string): Set<string> {
  return buildProjectCache(projectRoot)?.classes ?? new Set();
}

/** Auto-discover exported shared class-string constants from helper modules (e.g. ui-classes.ts) under projectRoot. */
export function discoverProjectStringConsts(projectRoot?: string): ReadonlyMap<string, string> {
  return buildProjectCache(projectRoot)?.stringConsts ?? new Map();
}

/** Auto-discover exported shared class-expression branches from helper modules (e.g. ui-classes.ts) under projectRoot. */
export function discoverProjectClassBranches(projectRoot?: string): ReadonlyMap<string, string[]> {
  return buildProjectCache(projectRoot)?.classBranches ?? new Map();
}

export interface CompositionIssue {
  rule: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  line: number;
  column?: number;
  repair?: string;
  semanticToken?: string;
  approvedUtility?: string;
}

/** Options for composition validation. */
export interface ValidationOptions {
  /** Semantic rhythm profile ID to validate against (e.g., 'default'). */
  semanticProfile?: Id;
  /** Project root path for rhythm overrides. */
  projectRoot?: string;
  /** Spacing density profile. Compact allows denser dashboard chrome. */
  densityProfile?: 'comfortable' | 'compact';
  /** Target template environment (astro/js/ts adjust template parsing and page-level checks). */
  environment?: 'html' | 'astro' | 'js' | 'ts' | 'react' | 'vue' | 'svelte';
  /** Basecoat style pack (mira/lyra default densityProfile to compact). */
  stylePack?: 'vega' | 'nova' | 'maia' | 'lyra' | 'mira' | 'luma' | 'sera' | 'rhea';
  /** Additional custom project CSS classes allowed alongside Basecoat namespaces. */
  allowClasses?: readonly string[];
  /** Strict FSM validation: elevate missing FSM data-state to errors. */
  enforceFsm?: boolean;
  /** Check legacy syntax & div nesting (used by quality inspector). */
  checkLegacySyntax?: boolean;
  /** Optional override for max UTF-8 input bytes (quality inspector uses 512 KiB). */
  maxBytes?: number;
  /** Inspection scope: 'document' (default) or 'main' (<main>...</main> preserving line numbers). */
  scope?: 'document' | 'main';
  /** Rendered CMS/SSR live-page mode (ignores CMS core inline resets, host scripts, and third-party plugin embeds). */
  cms?: boolean;
  /** Self-hosted site origins treated as local assets rather than external CDN dependencies. */
  allowedOrigins?: readonly string[];
  /** @internal Pre-collected same-origin set from prepareInspectionCode. */
  _preparedOrigins?: ReadonlySet<string>;
  /** @internal `assetCode` from prepareInspectionCode. */
  _preparedAssetCode?: string;
  /** @internal Skip redundant prepareInspectionCode pass when already prepared. */
  _skipPrepare?: boolean;
}

export const TW3_DEPRECATED_UTILITY =
  /^(?:(bg|text|border|divide|ring|placeholder)-opacity-(\d+)|flex-(shrink|grow)(?:-(0|1))?|overflow-ellipsis|decoration-(slice|clone))$/;

export const INTERACTIVE_PRIMITIVES = new Map<string, { defaultState: string; recipe: string }>([
  ['dialog', { defaultState: 'closed', recipe: 'dialog' }],
  ['alert-dialog', { defaultState: 'closed', recipe: 'alert-dialog' }],
  ['drawer', { defaultState: 'closed', recipe: 'drawer' }],
  ['sheet', { defaultState: 'closed', recipe: 'sheet' }],
  ['dropdown-menu', { defaultState: 'closed', recipe: 'dropdown-menu' }],
  ['popover', { defaultState: 'closed', recipe: 'popover' }],
  ['select', { defaultState: 'closed', recipe: 'select' }],
  ['combobox', { defaultState: 'closed', recipe: 'combobox' }],
  ['command', { defaultState: 'closed', recipe: 'command' }],
  ['accordion', { defaultState: 'closed', recipe: 'accordion' }],
  ['tabs', { defaultState: 'active', recipe: 'tabs' }],
  ['sidebar', { defaultState: 'expanded', recipe: 'navigation' }],
  ['carousel', { defaultState: 'at-start', recipe: 'carousel' }],
  ['context-menu', { defaultState: 'closed', recipe: 'context-menu' }],
  ['menubar', { defaultState: 'idle', recipe: 'menubar' }],
  ['navigation-menu', { defaultState: 'idle', recipe: 'navigation-menu' }],
  ['resizable', { defaultState: 'idle', recipe: 'resizable' }],
  ['input-otp', { defaultState: 'empty', recipe: 'input-otp' }],
]);

export function tw3AutoFix(util: string): string {
  const opacityMatch = /^(bg|text|border|divide|ring|placeholder)-opacity-(\d+)$/.exec(util);
  if (opacityMatch) {
    return `Replace '${util}' with Tailwind v4 slash alpha syntax (e.g. '${opacityMatch[1]}-primary/${opacityMatch[2]}').`;
  }
  const flexMatch = /^flex-(shrink|grow)(?:-(0|1))?$/.exec(util);
  if (flexMatch) {
    const suffix = flexMatch[2] !== undefined ? `-${flexMatch[2]}` : '';
    return `Replace '${util}' with Tailwind v4 '${flexMatch[1]}${suffix}'.`;
  }
  if (util === 'overflow-ellipsis') {
    return `Replace 'overflow-ellipsis' with 'text-ellipsis' (or 'truncate').`;
  }
  if (util.startsWith('decoration-')) {
    return `Replace '${util}' with 'box-${util}'.`;
  }
  return `Replace deprecated Tailwind v3 utility '${util}' with its Tailwind v4 equivalent.`;
}

export const SEMANTIC_TAGS = new Set([
  'main',
  'header',
  'nav',
  'section',
  'article',
  'aside',
  'footer',
]);

/** Shared UTF-8 byte limit for validate_composition input (validator + server schema). */
export const VALIDATE_COMPOSITION_MAX_BYTES = 262_144;

const LIMITATIONS = 'Static HTML/Framework heuristic: cannot resolve dynamic classes, imported layouts, external scripts, CSS overrides or runtime DOM. Missing imports may be supplied by a parent layout. This is not an accessibility or browser conformance audit.';
const RUNTIME_NETWORK = /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(|\b(?:axios|ky|graphql)\s*\(/;
const REACT_IMPORTS_OR_HOOKS = /(?:^|[<\s;{])(?:import\s+React\b|from\s+['"]react(?:['"]|\/)|createRoot\s*\(|hydrateRoot\s*\(|useState\s*\(|useEffect\s*\()/;
const JSX_COMPONENT_TAG = /(?:^|[<\s(\n])<\s*[A-Z][\w.]*(?:\s|\/?>)/;
const KPI_NUMERIC_TEXT = /^[-+~≈]?\s*(?:[$€£¥]\s*)?\d[\d.,' /:%+-]*(?:\s*(?:[$€£¥%]|k|m|b|ms|s|kb|mb|gb|pts?))?$/i;
const INTERACTIVE_OR_DARK_VARIANT = /^(?:hover|focus|focus-visible|focus-within|active|visited|dark|disabled|open|closed|checked|selected|indeterminate|placeholder|aria-[^:]+|data-[^:]+|group-[^:]+|peer-[^:]+|not-[^:]+|has-[^:]+)$/;
const SPACING_COMFORTABLE = new Set(['0', '2', '4', '6', '8', '12']);
const SPACING_COMPACT = new Set(['0', '1', '1.5', '2', '2.5', '3', '4', '5', '6', '8', '12']);
const MICRO_SPACING = new Set(['1', '1.5', '2.5', '3', '5']);
const VARIANTS = new Set(['default', 'primary', 'secondary', 'outline', 'ghost', 'destructive', 'link']);
const ITEM_ANATOMY_CLASSES = new Set([
  'item-title', 'item-description', 'item-media', 'item-content', 'item-actions', 'item-header',
  'card-compact', 'subcard',
]);
// Basecoat 1.5.2 component and anatomy classes recognized offline regardless of registry sync timing.
const BASECOAT_145_CLASSES = new Set([
  'attachment', 'attachment-icon', 'attachment-meta', 'attachment-name', 'attachment-size',
  'bubble', 'carousel', 'carousel-track', 'carousel-item', 'carousel-prev', 'carousel-next',
  'code-block', 'code-block-header', 'code-block-copy', 'context-menu', 'data-table', 'date-picker',
  'direction', 'hover-card', 'input-otp', 'input-otp-group', 'input-otp-slot', 'input-otp-separator',
  'marker', 'menubar', 'message', 'message-scroller', 'navigation-menu', 'questionnaire',
  'resizable', 'resizable-panel', 'resizable-handle', 'scrollbar', 'scrollbar-thin', 'sheet', 'sheet-header',
  'sheet-footer', 'toggle', 'toggle-group', 'trace', 'trace-step', 'typeset', 'typeset-scroll', 'not-typeset',
  'field-group', 'field-description', 'field-error',
]);

const DAISYUI_MIGRATION_HINTS: Record<string, string> = {
  'card-body': 'Use Basecoat .card > section (or .card p-6) instead of DaisyUI .card-body.',
  'card-actions': 'Use Basecoat .card > footer instead of DaisyUI .card-actions.',
  'card-bordered': 'Basecoat .card already provides a 1px ring shadow; remove .card-bordered.',
  'card-border': 'Basecoat .card already provides a 1px ring shadow; remove .card-border.',
  'card-side': 'Use flex-row or grid utilities on .card instead of DaisyUI .card-side.',
  'btn-circle': 'Use .btn with data-size="icon" and rounded-full instead of DaisyUI .btn-circle.',
  'btn-square': 'Use .btn with data-size="icon" instead of DaisyUI .btn-square.',
  'btn-wide': 'Use .btn with min-w-64 instead of DaisyUI .btn-wide.',
  'btn-block': 'Use .btn w-full instead of DaisyUI .btn-block.',
  'btn-active': 'Use .btn with aria-pressed="true" or data-state="active" instead of .btn-active.',
  'badge-ghost': 'Use .badge data-variant="outline" or data-variant="secondary" instead of .badge-ghost.',
  'badge-neutral': 'Use .badge data-variant="secondary" instead of .badge-neutral.',
  'badge-info': 'Use .badge data-variant="secondary" instead of .badge-info.',
  'badge-success': 'Use .badge data-variant="secondary" instead of .badge-success.',
  'badge-warning': 'Use .badge data-variant="outline" instead of .badge-warning.',
  'badge-error': 'Use .badge data-variant="destructive" instead of .badge-error.',
  'input-bordered': 'Basecoat .input is bordered by default; remove .input-bordered.',
  'select-bordered': 'Basecoat .select is bordered by default; remove .select-bordered.',
  'textarea-bordered': 'Basecoat .textarea is bordered by default; remove .textarea-bordered.',
  'table-zebra': 'Use even:bg-muted/30 on <tr> instead of DaisyUI .table-zebra.',
  'table-pin-rows': 'Use sticky top-0 on <thead> instead of DaisyUI .table-pin-rows.',
  'drawer-toggle': 'Use Basecoat .drawer / .sheet with basecoat-css/drawer instead of DaisyUI .drawer-toggle.',
  'drawer-content': 'Use Basecoat .drawer / <dialog class="sheet"> body instead of DaisyUI .drawer-content.',
  'drawer-side': 'Use Basecoat <dialog class="sheet" data-side="left|right"> instead of DaisyUI .drawer-side.',
};
// Pre-1.0 compatibility classes (moved to basecoat-css/compat in Basecoat 1.x).
const LEGACY_COMPAT_CLASSES = new Set([
  'btn-primary', 'btn-secondary', 'btn-outline', 'btn-ghost', 'btn-destructive', 'btn-link',
  'btn-sm', 'btn-lg', 'btn-xs', 'btn-icon', 'btn-icon-sm', 'btn-icon-lg', 'btn-icon-xs',
  'btn-icon-outline', 'btn-icon-ghost', 'btn-icon-secondary', 'btn-icon-destructive',
  'badge-primary', 'badge-secondary', 'badge-outline', 'badge-destructive',
  'alert-destructive', 'ui-card',
]);
// Curated local anatomy used by the offline dashboard fixture. These are
// deliberately metadata-backed project classes, not additions to Basecoat CSS.
const CURATED_COMPOSITION_CLASSES = new Set([
  'sidebar-backdrop',
  'sidebar-icon',
  'field-group',
  'field-legend',
  'field-description',
  'field-error',
  'field-label',
  // Required by chart rule CHART-01 and every chart blueprint.
  'chart-container',
]);
const ISSUE_CAP = 24;
const SIZES = new Set(['xs', 'default', 'sm', 'lg', 'icon', 'icon-xs', 'icon-sm', 'icon-lg']);
const BASECOAT_CLASSES = new Set([...registry.upstream.css_classes, ...BASECOAT_145_CLASSES]);
const TAILWIND_OVERLAP = /^(?:table-(?:auto|fixed|caption|cell|column|column-group|footer-group|header-group|row|row-group)|select-(?:auto|all|none|text)|field-sizing-(?:content|fixed))$/;
// Reserve Basecoat component namespaces; unrelated project and Tailwind classes are allowed.
const COMPONENT_FAMILY = /^(?:ui-(?:card|button|input|dialog|tabs|table|select|textarea|badge|alert)(?:-[\w-]+)?|(?:btn|card|dialog|tabs|alert|alert-dialog|attachment|avatar|badge|breadcrumb|bubble|button-group|calendar|carousel|chart|code-block|collapsible|combobox|command|context-menu|data-table|date-picker|direction|drawer|dropdown-menu|empty|field|hover-card|input|input-group|input-otp|item|kbd|label|marker|menubar|message|message-scroller|navigation-menu|popover|progress|questionnaire|resizable|scroll-area|scrollbar|select|separator|sheet|sidebar|skeleton|slider|sonner|spinner|switch|table|textarea|toast|toaster|toggle|toggle-group|trace|typeset)-[\w-]+)$/;
const CMS_ALLOWED_CLASSES = /^(?:attachment-(?:thumbnail|medium|medium_large|large|full|woocommerce_[\w-]+|\d+x\d+)|input-text|item-\d+|(?:menu|page|cat)-item(?:-[\w-]+)?)$/;
const VOID_HTML_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

/** Keep top-level JS/TS text (depth 0) and `{...}` expressions while masking HTML prose and comments/rawtext blocks. */
function extractReactScanText(template: string): string {
  const masked = template.replace(
    /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?(?:<\/\s*\1\s*>|$)/gi,
    maskNonLineChars,
  );
  const lastGt = masked.lastIndexOf('>');
  let out = '';
  let tagDepth = 0;
  let braceDepth = 0;
  let i = 0;
  while (i < masked.length) {
    const ch = masked[i]!;
    if (ch === '{') {
      braceDepth++;
      out += ch;
      i++;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      out += ch;
      i++;
      continue;
    }
    if (ch === '<' && braceDepth === 0 && i < lastGt) {
      const next = masked[i + 1] ?? '';
      if (next === '/' || /[a-zA-Z]/.test(next)) {
        let j = i + (next === '/' ? 2 : 1);
        const nameStart = j;
        while (j < masked.length && /[\w:.-]/.test(masked[j]!)) j++;
        const tag = masked.slice(nameStart, j).toLowerCase();
        let q = '';
        while (j < masked.length) {
          const c = masked[j]!;
          if (q) { if (c === q) q = ''; }
          else if (c === '"' || c === "'") q = c;
          else if (c === '>' || c === '<') break;
          j++;
        }
        if (j < masked.length && masked[j] === '>') {
          const isSelfClose = masked[j - 1] === '/' || /\s\/\s*$/.test(masked.slice(Math.max(nameStart, j - 4), j));
          if (next === '/') tagDepth = Math.max(0, tagDepth - 1);
          else if (!isSelfClose && !VOID_HTML_TAGS.has(tag)) tagDepth++;
          out += maskNonLineChars(masked.slice(i, j + 1));
          i = j + 1;
          continue;
        }
        out += maskNonLineChars(masked.slice(i, j));
        i = j;
        continue;
      }
    }
    out += tagDepth === 0 || braceDepth > 0 ? ch : (ch === '\n' ? '\n' : ' ');
    i++;
  }
  return out;
}
const SEMANTIC_TOKEN = /^(?:p-density-|gap-rhythm-|text-(?:heading-|body$|muted$)|bg-surface-|border-subtle$)/;
const SAFE_ANCHOR = /^[a-z][a-z0-9-]*$/;
const TYPOGRAPHY_UTILITY = /^text-(?:xs|sm|base|lg|xl|[2-9]xl)$/;
const ARBITRARY_COLOR = /^(?:bg|border|text|from|via|to)-\[(?:#|rgba?\(|hsla?\(|oklch\(|lab\(|lch\(|color:(?!var\(--))/i;
const ARBITRARY_DIMENSION = /^(?:w|h|min-w|max-w|min-h|max-h|size|p[trblxyse]?|m[trblxyse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left)-\[\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|ch|dvh|svh|lvh)\]$/i;
const COLOR_NAMES = /^(?:transparent|current|inherit|black|white|background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|chart-[1-5]|sidebar(?:-[a-z-]+)?|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|100|200|300|400|500|600|700|800|900|950))(?:\/\d{1,3})?$/;
const NON_COLOR_TEXT = /^(?:left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|xs|sm|base|lg|xl|[2-9]xl)$/;
const NON_COLOR_BORDER = /^(?:0|2|4|8|x|y|s|e|t|r|b|l|x-0|x-2|x-4|x-8|y-0|y-2|y-4|y-8|s-0|s-2|s-4|s-8|e-0|e-2|e-4|e-8|t-0|t-2|t-4|t-8|r-0|r-2|r-4|r-8|b-0|b-2|b-4|b-8|l-0|l-2|l-4|l-8|solid|dashed|dotted|double|hidden|none|collapse|separate)$/;
const NON_COLOR_BACKGROUND = /^(?:auto|cover|contain|fixed|local|scroll|clip-(?:border|padding|content|text)|origin-(?:border|padding|content)|(?:center|top|right|bottom|left)(?:-(?:top|bottom|left|right))?|no-repeat|repeat(?:-x|-y|-round|-space)?)$/;

/**
 * Canonical relative luminance (sRGB Y in [0, 1]) for Basecoat default neutral tokens in Light mode.
 * Used for deterministic WCAG 2.1 contrast ratio & APCA Lc evaluation of semantic token pairings.
 */
const SEMANTIC_TOKEN_LUMINANCE_LIGHT: Record<string, number> = {
  background: 1.0,
  card: 1.0,
  popover: 1.0,
  surface: 1.0,
  white: 1.0,
  secondary: 0.91,
  muted: 0.91,
  accent: 0.91,
  border: 0.82,
  input: 0.82,
  'muted-foreground': 0.175,
  destructive: 0.14,
  foreground: 0.008,
  'card-foreground': 0.008,
  'popover-foreground': 0.008,
  'secondary-foreground': 0.012,
  'accent-foreground': 0.012,
  primary: 0.012,
  black: 0.0,
  'primary-foreground': 0.97,
  'destructive-foreground': 0.97,
};

const EXPECTED_FOREGROUND_FOR_BG: Record<string, string> = {
  primary: 'text-primary-foreground',
  destructive: 'text-destructive-foreground',
  secondary: 'text-secondary-foreground',
  accent: 'text-accent-foreground',
  card: 'text-card-foreground (or text-foreground)',
  popover: 'text-popover-foreground (or text-foreground)',
  background: 'text-foreground',
  muted: 'text-foreground',
};

function luminanceToSrgbChannel(y: number): number {
  const c = Math.max(0, Math.min(1, y));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function srgbChannelToLuminance(srgb: number): number {
  const c = Math.max(0, Math.min(1, srgb));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function wcagContrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function apcaContrastLc(textLum: number, bgLum: number): number {
  const txtY = Math.max(0, textLum);
  const bgY = Math.max(0, bgLum);
  const sapc = bgY > txtY
    ? (Math.pow(bgY, 0.56) - Math.pow(txtY, 0.57)) * 1.14
    : (Math.pow(bgY, 0.65) - Math.pow(txtY, 0.62)) * 1.14;
  if (Math.abs(sapc) < 0.1) return 0;
  return Number(((sapc > 0 ? sapc - 0.027 : sapc + 0.027) * 100).toFixed(1));
}

function parseSemanticColorToken(cls: string, prefix: 'bg' | 'text'): { token: string; alpha: number } | null {
  if (!cls.startsWith(`${prefix}-`)) return null;
  const raw = cls.slice(prefix.length + 1).replace(/^color-/, '');
  const [tokenPart, alphaPart] = raw.split('/');
  if (!tokenPart || !(tokenPart in SEMANTIC_TOKEN_LUMINANCE_LIGHT)) return null;
  const alpha = alphaPart !== undefined ? Number(alphaPart) / 100 : 1;
  if (Number.isNaN(alpha) || alpha <= 0 || alpha > 1) return null;
  return { token: tokenPart, alpha };
}

/** A node's resting background: a known token, 'unknown' (palette, custom or image value, inline style) or none declared. */
function restingBackground(node: HtmlNode): { token: string; alpha: number } | 'unknown' | null { // secret-scan: ignore (CSS colour token)
  if (/(?:^|;)\s*background(?:-color|-image)?\s*:/i.test(node.attrs.style ?? '')) return 'unknown';
  const tokens = node.classes // secret-scan: ignore (CSS colour tokens)
    .filter(isRestingLightUtility)
    .map(utility)
    .filter(c => c.startsWith('bg-') && !NON_COLOR_BACKGROUND.test(c.slice(3)) && !/^bg-(?:transparent|current|inherit|none)$/.test(c))
    .map(c => parseSemanticColorToken(c, 'bg'));
  return tokens.includes(null) ? 'unknown' : tokens[0] ?? null;
}

function isMicroChromeContext(node: HtmlNode, nodes: HtmlNode[]): boolean {
  if (node.tag === 'a' || node.tag === 'nav' || node.tag === 'header' || node.tag === 'td' || node.tag === 'th') return true;
  const classes = node.classes.map(utility);
  if (classes.includes('badge') || classes.includes('sidebar') || classes.some(c => c.startsWith('badge-'))) {
    return true;
  }
  let parent = node.parent;
  while (parent !== null) {
    const ancestor = nodes[parent]!;
    if (
      ancestor.tag === 'nav' || ancestor.tag === 'header' ||
      ancestor.tag === 'td' ||
      ancestor.tag === 'th' ||
      ancestor.tag === 'table' ||
      ancestor.classes.map(utility).some(c => c === 'badge' || c === 'sidebar' || c.startsWith('badge-'))
    ) {
      return true;
    }
    parent = ancestor.parent;
  }
  return false;
}

function importedModule(value: string): string | undefined {
  const bare = /^basecoat-css\/([\w-]+)(?:\.min)?(?:\.js)?$/.exec(value);
  if (bare) return bare[1];
  return /(?:^|\/)([\w-]+)(?:\.min)?\.js(?:[?#].*)?$/.exec(value)?.[1];
}

/** Tailwind variants may contain colons in arbitrary selectors or values. */
function utility(token: string): string {
  let depth = 0; let start = 0;
  for (let i = 0; i < token.length; i++) {
    if (token[i] === '[' || token[i] === '(') depth++;
    else if (token[i] === ']' || token[i] === ')') depth = Math.max(0, depth - 1);
    else if (token[i] === ':' && depth === 0) start = i + 1;
  }
  return token.slice(start).replace(/^!|!$/g, '');
}

function isRestingLightUtility(rawToken: string): boolean {
  const prefixes: string[] = [];
  let depth = 0;
  let segmentStart = 0;
  for (let i = 0; i < rawToken.length; i++) {
    const ch = rawToken[i]!;
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) {
      prefixes.push(rawToken.slice(segmentStart, i));
      segmentStart = i + 1;
    }
  }
  return prefixes.every(prefix => !INTERACTIVE_OR_DARK_VARIANT.test(prefix));
}

function hasTabularNumsInAncestry(node: HtmlNode, nodes: HtmlNode[]): boolean {
  let current: HtmlNode | undefined = node;
  while (current) {
    if (current.classes.map(utility).includes('tabular-nums')) return true;
    current = current.parent === null ? undefined : nodes[current.parent];
  }
  return false;
}

function isPrimary(node: HtmlNode): boolean {
  return node.classes.includes('btn-primary') || (node.classes.includes('btn') && (!node.attrs['data-variant'] || ['default', 'primary'].includes(node.attrs['data-variant']!)));
}

/** Get semantic token mappings for validation. */
interface SemanticContext {
  byUtility: Map<string, string>;
  byToken: Map<string, string>;
}

function getSemanticMappings(profileId?: Id, projectRoot?: string): SemanticContext | null {
  if (!profileId) return null;
  const profile = defaultSemanticsStore.getEffectiveRhythmProfile(profileId, projectRoot);
  const mappings = profile.families
    .flatMap(family => family.mappings)
    .sort((a, b) => a.id.localeCompare(b.id));
  return {
    byUtility: new Map(mappings.map(mapping => [mapping.value, mapping.id])),
    byToken: new Map(mappings.map(mapping => [mapping.id, mapping.value])),
  };
}

/** Check if a utility class has a semantic equivalent. */
function checkSemanticViolation(token: string, semanticMappings: SemanticContext | null): {
  message: string;
  repair: string;
  semanticToken: string;
  approvedUtility: string;
} | null {
  if (!semanticMappings) return null;
  const direct = semanticMappings.byUtility.get(token);
  if (direct) {
    return {
      message: `Approved implementation utility '${token}' maps to semantic token '${direct}'.`,
      repair: `Keep '${token}' as the executable class and record semantic token '${direct}' in design metadata.`,
      semanticToken: direct,
      approvedUtility: token,
    };
  }
  return null;
}

function isColorUtility(token: string): boolean {
  const match = /^(bg|border|text)-(.+)$/.exec(token);
  if (!match) return false;
  const [, family, value] = match;
  if (family === 'text' && NON_COLOR_TEXT.test(value!)) return false;
  if (family === 'border' && NON_COLOR_BORDER.test(value!)) return false;
  if (family === 'bg' && NON_COLOR_BACKGROUND.test(value!)) return false;
  return COLOR_NAMES.test(value!);
}

export function hasUnsafeImeEnterSubmit(source: string): boolean {
  const clean = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return (
    /\bkeydown\b/.test(clean) &&
    /\.key\s*===\s*['"`]Enter['"`]/.test(clean) &&
    /\b(?:requestSubmit|submit|sendMessage|dispatchEvent)\s*\(/.test(clean) &&
    !/\bisComposing\b|\bkeyCode\s*[!=]==?\s*229\b/.test(clean)
  );
}

const EXTERNAL_URL = /^\s*(?:https?:)?\/\//i;
const WP_CORE_STYLE_ID = /^(?:wp-(?:img-auto-sizes-contain|emoji-styles|block-library|fonts)|global-styles|classic-theme-styles|core-block-supports)(?:-inline-css)?$/i;

function extractOrigin(rawUrl: string): string | null {
  try {
    const url = rawUrl.trim();
    const parsed = new URL(url.startsWith('//') ? `https:${url}` : url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function collectDocumentOrigins(code: string, allowedOrigins?: readonly string[]): Set<string> {
  const origins = new Set<string>();
  for (const raw of allowedOrigins ?? []) {
    const origin = extractOrigin(raw);
    if (origin) origins.add(origin);
  }
  for (const match of code.matchAll(/<link\b[^<>]*>/gi)) {
    const tag = match[0];
    const rel = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const rels = (rel?.[1] ?? rel?.[2] ?? rel?.[3] ?? '').toLowerCase().split(/\s+/);
    if (!rels.includes('canonical')) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const origin = extractOrigin(href?.[1] ?? href?.[2] ?? href?.[3] ?? '');
    if (origin) origins.add(origin);
  }
  for (const match of code.matchAll(/<meta\b[^<>]*>/gi)) {
    const tag = match[0];
    const prop = /\bproperty\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    if ((prop?.[1] ?? prop?.[2] ?? prop?.[3] ?? '').toLowerCase() !== 'og:url') continue;
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const origin = extractOrigin(content?.[1] ?? content?.[2] ?? content?.[3] ?? '');
    if (origin) origins.add(origin);
  }
  for (const match of code.matchAll(/<base\b[^<>]*>/gi)) {
    const tag = match[0];
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const origin = extractOrigin(href?.[1] ?? href?.[2] ?? href?.[3] ?? '');
    if (origin) origins.add(origin);
  }
  return origins;
}

function maskNonLineChars(segment: string): string {
  return segment.replace(/[^\r\n]/g, ' ');
}

function maskBalancedDivByRegex(html: string, openTagPattern: RegExp): string {
  const ranges: Array<[number, number]> = [];
  const divTagRe = /<\/?div\b[^>]*>/gi;
  let cursor = 0;
  for (const match of html.matchAll(openTagPattern)) {
    const start = match.index ?? -1;
    if (start < cursor) continue;
    let depth = 1;
    divTagRe.lastIndex = start + match[0].length;
    let end = -1;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = divTagRe.exec(html)) !== null) {
      if (tagMatch[0].startsWith('</')) {
        depth -= 1;
        if (depth === 0) {
          end = tagMatch.index + tagMatch[0].length;
          break;
        }
      } else if (!tagMatch[0].endsWith('/>')) {
        depth += 1;
      }
    }
    if (end !== -1) {
      ranges.push([start, end]);
      cursor = end;
    }
  }
  if (ranges.length === 0) return html;
  let out = '';
  let pos = 0;
  for (const [start, end] of ranges) {
    out += html.slice(pos, start) + maskNonLineChars(html.slice(start, end));
    pos = end;
  }
  return out + html.slice(pos);
}

/** CSS without comments, PHP, CDO/CDC, strings and @layer blocks, so only unlayered rules remain. One pass, brace matched. */
function unlayeredCss(css: string): string {
  let out = '';
  let kept = 0;
  let depth = 0;
  for (const match of css.matchAll(/\/\*[\s\S]*?(?:\*\/|$)|<\?[\s\S]*?(?:\?>|$)|<!--|-->|(?<![^\s{};])\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|@layer\b[^{};@]*\{|[{}]/g)) {
    const token = match[0]; // secret-scan: ignore (CSS brace or at-rule text)
    const end = match.index + token.length;
    if (depth) {
      if (token === '}') depth--;
      else if (token === '{' || token.startsWith('@')) depth++;
      if (!depth) kept = end;
    } else if (token !== '{' && token !== '}') {
      out += `${css.slice(kept, match.index)} `;
      kept = end;
      if (token.startsWith('@')) depth = 1;
    }
  }
  return depth ? out : out + css.slice(kept);
}

export interface PreparedInspection {
  code: string;
  origins: Set<string>;
  /** Whole document when scope "main" narrowed `code`: its <style> and <script> nodes still apply to <main>. */
  assetCode?: string;
}

// The comment body may not reach the next opener, which keeps the scan linear.
const JSX_COMMENT = /\{\s*\/\*(?:(?!\*\/|\{\s*\/\*)[\s\S])*\*\/\s*\}/g;

/** Isolate <main> (scope: "main") and mask third-party CMS embeds (cms: true) while preserving 1-based line numbers. */
export function prepareInspectionCode(code: string, options: ValidationOptions = {}): PreparedInspection {
  const origins = collectDocumentOrigins(code, options.allowedOrigins);
  let prepared = code;

  // Only the opening fence: matching the whole frontmatter block here would add another costly scan.
  if (options.environment === 'astro' || /^\uFEFF?---\s*\n/.test(prepared)) {
    prepared = prepared.replace(JSX_COMMENT, maskNonLineChars);
  }

  let assetCode: string | undefined;
  if (options.scope === 'main') {
    const mainMatch = /<main\b[\s\S]*?<\/main>/i.exec(prepared);
    if (mainMatch) {
      assetCode = prepared;
      const start = mainMatch.index;
      const end = start + mainMatch[0].length;
      prepared = maskNonLineChars(prepared.slice(0, start)) + mainMatch[0] + maskNonLineChars(prepared.slice(end));
    }
  }

  if (options.cms) {
    prepared = maskBalancedDivByRegex(
      prepared,
      /<div\b[^>]*\b(?:id\s*=\s*["']wpadminbar["']|class\s*=\s*["'][^"']*\b(?:gform_wrapper|wpcf7)\b[^"']*["'])[^>]*>/gi,
    );
    prepared = prepared.replace(/<form\b[^>]*\bid\s*=\s*["']gform_\d+["'][^>]*>[\s\S]*?<\/form>/gi, maskNonLineChars);
  }

  return { code: prepared, origins, assetCode };
}

export function validateComposition(rawCode: string, options: ValidationOptions = {}) {
  const issues: CompositionIssue[] = [];
  let truncated = false;
  let hasErrors = false;
  let droppedErrors = 0;
  const compactPackDefault = options.stylePack === 'mira' || options.stylePack === 'lyra';
  const densityProfile = options.densityProfile ?? (compactPackDefault ? 'compact' : 'comfortable');
  const spacingSteps = densityProfile === 'compact' ? SPACING_COMPACT : SPACING_COMFORTABLE;
  const seenSemanticUtilities = new Set<string>();
  const report = (
    rule: string,
    severity: CompositionIssue['severity'],
    message: string,
    line: number,
    repair?: string,
    details: Pick<CompositionIssue, 'column' | 'semanticToken' | 'approvedUtility'> = {},
  ) => {
    if (rule === 'semantic-token-available' && details.approvedUtility) {
      if (seenSemanticUtilities.has(details.approvedUtility)) return;
      seenSemanticUtilities.add(details.approvedUtility);
    }
    if (severity === 'error') hasErrors = true;
    if (issues.length >= ISSUE_CAP) {
      truncated = true;
      if (severity === 'error') droppedErrors++;
      if (severity !== 'info') {
        let infoIdx = -1;
        for (let idx = issues.length - 1; idx >= 0; idx--) {
          if (issues[idx]!.severity === 'info') {
            infoIdx = idx;
            break;
          }
        }
        if (infoIdx !== -1) {
          issues.splice(infoIdx, 1);
        } else {
          return;
        }
      } else {
        return;
      }
    }
    issues.push({
      rule,
      severity,
      message: message.slice(0, 240),
      line,
      ...details,
      ...(repair ? { repair: repair.slice(0, 240) } : {}),
    });
  };
  const maxBytes = options.maxBytes ?? VALIDATE_COMPOSITION_MAX_BYTES;
  if (Buffer.byteLength(rawCode, 'utf8') > maxBytes) {
    report('input-size', 'error', `Code exceeds the ${Math.round(maxBytes / 1024)} KiB UTF-8 limit. Validate a smaller component.`, 1);
    return { valid: false, issues, truncated: true, limitations: LIMITATIONS };
  }
  const prepared = options._skipPrepare
    ? { code: rawCode, origins: options._preparedOrigins ?? collectDocumentOrigins(rawCode, options.allowedOrigins), assetCode: options._preparedAssetCode }
    : prepareInspectionCode(rawCode, options);
  const code = prepared.code;
  const documentOrigins = prepared.origins;

  const astroFrontmatter = /^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/.exec(code);
  const isScriptModule = options.environment === 'js' || options.environment === 'ts';
  const isAstro = options.environment === 'astro' || Boolean(astroFrontmatter);
  const templateBody = astroFrontmatter ? code.slice(astroFrontmatter[0].length) : code;

  // Arrows and legal signs are text symbols. Comments/rawtext blocks are masked, not removed, so the match index gives the line.
  const emojiSource = isScriptModule
    ? code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, maskNonLineChars)
    : code.replace(
        /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?(?:<\/\s*\1\s*>|$)/gi,
        maskNonLineChars,
      );
  const emojiScanText = emojiSource.replace(
    /[\u00a9\u00ae\u2122\u2194-\u2199\u21a9\u21aa](?!\uFE0F)/g,
    ' ',
  );
  const emojiMatch = /\p{Extended_Pictographic}/u.exec(emojiScanText);
  if (emojiMatch) {
    const codePoint = emojiMatch[0].codePointAt(0)!;
    const hex = `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
    report(
      'emoji-usage',
      'error',
      `Emojis are strictly forbidden (found ${hex}). Use inline SVG (e.g., Phosphor Icons) instead.`,
      emojiScanText.slice(0, emojiMatch.index).split('\n').length,
    );
  }
  const componentTagsAllowed = isAstro || options.environment === 'vue' || options.environment === 'svelte';
  if (Buffer.byteLength(code, 'utf8') <= maxBytes && /@tailwind\s+(?:base|components|utilities)\b/.test(code)) {
    report(
      'tailwind-v3-directive',
      'error',
      'Deprecated Tailwind v3 @tailwind directive detected.',
      1,
      'Use Tailwind v4 CSS-first imports: @import "tailwindcss"; @import "basecoat-css/vega";',
    );
  }
  const projectBranches = discoverProjectClassBranches(options.projectRoot);
  const parsedHtml = parseHtmlWithDiagnostics(code, projectBranches, { scriptModule: isScriptModule });
  const nodes = parsedHtml.nodes;
  const isExternalAsset = (url: string) => {
    if (!EXTERNAL_URL.test(url)) return false;
    const origin = extractOrigin(url);
    const isSameOrigin = origin !== null && documentOrigins.has(origin);
    const isCmsPluginAsset = Boolean(options.cms) && /\/wp-(?:includes|content\/plugins)\//i.test(url);
    return !isSameOrigin && !isCmsPluginAsset;
  };
  const reportExternalAsset = (line: number) =>
    report('cdn-dependency', 'error', 'External dependencies (e.g. CDNs) for scripts or stylesheets are forbidden. Use local modules or inline SVGs.', line);
  for (const node of nodes) {
    if (node.tag === 'script') {
      if (isExternalAsset(node.attrs.src ?? '')) reportExternalAsset(node.line);
    } else if (node.tag === 'link') {
      const rels = (node.attrs.rel ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const asAttr = (node.attrs.as ?? '').toLowerCase();
      if (
        rels.includes('stylesheet') ||
        rels.includes('modulepreload') ||
        (rels.includes('preload') && (asAttr === 'style' || asAttr === 'script'))
      ) {
        if (isExternalAsset(node.attrs.href ?? '')) reportExternalAsset(node.line);
      }
    }
  }
  for (const diagnostic of parsedHtml.diagnostics) {
    report(
      `html-parser-${diagnostic.code}`,
      diagnostic.severity,
      diagnostic.message,
      diagnostic.line,
      undefined,
      { column: diagnostic.column },
    );
  }
  const isExecutableScript = (node: HtmlNode) => node.tag === 'script' && ['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'].includes((node.attrs.type ?? '').trim().toLowerCase());
  const scripts = nodes.filter(isExecutableScript);
  if (!isScriptModule) {
    const hasReactHooks =
      (astroFrontmatter !== null && REACT_IMPORTS_OR_HOOKS.test(astroFrontmatter[0])) ||
      scripts.some(s => REACT_IMPORTS_OR_HOOKS.test(s.content ?? '')) ||
      REACT_IMPORTS_OR_HOOKS.test(extractReactScanText(templateBody));
    if (
      hasReactHooks ||
      (!componentTagsAllowed && JSX_COMPONENT_TAG.test(templateBody.replace(/<!--[\s\S]*?(?:-->|$)/g, '')))
    ) {
      report(
        'react-runtime',
        'error',
        'React imports, runtime mounting, hooks, and JSX component output are forbidden in Basecoat compositions.',
        1,
        'Use framework-neutral Astro/HTML and keep runtime behavior in the host application.',
      );
    }
  }
  // Lint rules read `nodes`; declared classes and loaded modules come from the whole document.
  const assetNodes = prepared.assetCode
    ? parseHtmlWithDiagnostics(prepared.assetCode, projectBranches, { scriptModule: isScriptModule }).nodes
    : nodes;
  const assetScripts = assetNodes.filter(isExecutableScript);
  // URL imports load from a CDN just like script src; a JS/TS module has no script node of its own.
  // The cap bounds the line lookup, which rescans the source for every hit.
  for (const url of (isScriptModule ? scriptImports(code) : []).filter(isExternalAsset).slice(0, ISSUE_CAP)) {
    reportExternalAsset(code.slice(0, code.indexOf(url)).split('\n').length);
  }
  for (const script of scripts) {
    for (const url of scriptImports(script.content ?? '').filter(isExternalAsset)) reportExternalAsset(script.line);
  }
  if (!isAstro && !isScriptModule && !options.cms) {
    const netScript = scripts.find(script => RUNTIME_NETWORK.test(script.content ?? ''));
    const netInlineAttrNode = netScript
      ? undefined
      : nodes.find(node =>
          Object.entries(node.attrs).some(
            ([attrName, attrVal]) => attrName.toLowerCase().startsWith('on') && RUNTIME_NETWORK.test(attrVal ?? ''),
          ),
        );
    const netNode = netScript ?? netInlineAttrNode;
    if (netNode) {
      report(
        'runtime-network',
        'error',
        'Runtime network access is forbidden in offline compositions; keep data loading and transport in the host application.',
        netNode.line,
        'Remove fetch/XHR/WebSocket/EventSource and network client calls from the static composition.',
      );
    }
  }
  const hasCustomRangeController = assetScripts.some(script => /--(?:slider-value|range-fill)\b/.test(script.content ?? ''));
  const usesNativeAccordionHtml = (accNode: HtmlNode): boolean => {
    if (accNode.attrs['data-multiple'] !== undefined) return true;
    let hasDetails = false;
    let allDetailsHaveName = true;
    for (const candidate of nodes) {
      if (candidate.tag !== 'details') continue;
      let ptr = candidate.parent;
      let isDescendant = false;
      while (ptr !== null) {
        if (nodes[ptr] === accNode) {
          isDescendant = true;
          break;
        }
        ptr = nodes[ptr]!.parent;
      }
      if (isDescendant) {
        hasDetails = true;
        if (!candidate.attrs.name?.trim()) {
          allDetailsHaveName = false;
        }
      }
    }
    return hasDetails && allDetailsHaveName;
  };
  const importOrder = isScriptModule
    ? scriptImports(code)
    : assetScripts.flatMap(node => node.attrs.src ? [node.attrs.src] : scriptImports(node.content ?? ''));
  const imported = new Set(importOrder);
  // A literal script src identifies an actual script, unlike a URL in prose or comments.
  for (const script of assetScripts) if (script.attrs.src) imported.add(script.attrs.src);

  // Initialize semantic validation if profile is specified
  let semanticMappings: SemanticContext | null = null;
  if (options.semanticProfile) {
    try {
      semanticMappings = getSemanticMappings(options.semanticProfile, options.projectRoot);
    } catch {
      report(
        'semantic-profile-invalid',
        'error',
        `Unknown or invalid semantic profile '${options.semanticProfile}'.`,
        1,
        'Use a compiled rhythm profile returned by get_rhythm_rules.',
      );
    }
  }
  const hasImport = (name: string) => [...imported].some(value => importedModule(value) === name);
  const bundle = hasImport('all');
  const required = new Map<string, number>();
  const primaryByParent = new Map<number | null, HtmlNode[]>();
  for (const script of scripts) {
    if (scriptImports(script.content ?? '').some(value => value.startsWith('basecoat-css/') && importedModule(value) === 'all')) {
      report('all-js-bundle', 'error', 'Do not import "basecoat-css/all". Import "basecoat-css/basecoat" followed by the granular modules the page uses.', script.line);
    }
    if (('is:inline' in script.attrs || script.attrs.type === 'module') && scriptImports(script.content ?? '').some(value => value.startsWith('basecoat-css/'))) {
      report('unbundled-bare-import', 'warning', 'In Astro, is:inline or explicit type="module" bypasses script bundling. Use a plain processed <script> for bare Basecoat imports; HTML needs an import map or browser URLs.', script.line);
    }
  }
  const DARK_CLASS_JS = /classList\.(?:toggle|add)\(\s*['"`]dark['"`]/;
  const THEME_KEY = /theme|mode|scheme|dark|appearance/i;
  const darkScript = scripts.find(script => DARK_CLASS_JS.test(script.content ?? ''));
  const darkMedia = nodes.find(node => node.tag === 'style' && /prefers-color-scheme\s*:\s*dark/i.test(node.content ?? ''));
  if (darkMedia && (darkScript || /\.dark(?![\w-])/.test(darkMedia.content ?? ''))) {
    report('theme-strategy-mixed', 'warning', 'Both @media (prefers-color-scheme: dark) and a .dark class strategy are present; dark tokens leak into light mode on dark-OS clients.', darkMedia.line, 'Keep class-based html.dark only. See basecoat://design/theming.');
  }
  const hasCompatImport = assetNodes.some(
    node => node.tag === 'style' && /@import\s+['"]basecoat-css\/compat(?:\.css)?['"]/.test(node.content ?? ''),
  );
  const localStyleClasses = new Set<string>([
    ...(options.allowClasses ?? []),
    ...discoverProjectCssClasses(options.projectRoot),
  ]);
  for (const styleNode of assetNodes) {
    if (styleNode.tag !== 'style') continue;
    for (const match of (styleNode.content ?? '').matchAll(/\.([a-z][a-z0-9_-]*)\b/g)) {
      localStyleClasses.add(match[1]!);
    }
  }
  for (const styleNode of nodes) {
    if (styleNode.tag !== 'style') continue;
    const css = styleNode.content ?? '';
    const stylePackMatches = [...css.matchAll(/@import\s+['"]basecoat-css(?:\/(vega|nova|maia|lyra|mira|luma|sera|rhea))?(?:\.css)?['"]/g)];
    if (stylePackMatches.length >= 2) {
      report(
        'duplicate-style-pack-import',
        'warning',
        'Multiple Basecoat style bundles imported together; basecoat-css already includes Vega. Import only one style pack (e.g. @import "basecoat-css/mira";).',
        styleNode.line,
        'Keep a single @import "basecoat-css/<pack>"; (or basecoat-css/base + styles/<pack> + components/*.css).',
      );
    } else if (/@import\s+["']basecoat-css(?:\/(?:vega|nova|maia|lyra|mira|luma|sera|rhea))?["']\s*;/i.test(css)) {
      report(
        'monolithic-basecoat-css',
        'info',
        'Monolithic Basecoat CSS import loads all 50+ component stylesheets; prefer selective basecoat-css/base + basecoat-css/components/*.css for Mobile PageSpeed 100.',
        styleNode.line,
        'Call basecoat_setup_config with components=[...] for lean granular imports.',
      );
    }
    for (const blockMatch of css.matchAll(/(?::root|\.dark)\s*\{(?=([^{}]*))/g)) {
      const block = blockMatch[1] ?? '';
      const cardVal = /--card\s*:\s*([^;}\n]+)/.exec(block)?.[1]?.trim().toLowerCase();
      const secondaryVal = /--secondary\s*:\s*([^;}\n]+)/.exec(block)?.[1]?.trim().toLowerCase();
      if (cardVal && secondaryVal && cardVal === secondaryVal) {
        report(
          'secondary-card-surface-collision',
          'warning',
          'CSS token --secondary equals --card, making .badge[data-variant="secondary"] invisible inside .card.',
          styleNode.line,
          'Give --secondary a distinct surface value (for example matching --muted).',
        );
        break;
      }
    }
    const styleId = styleNode.attrs.id ?? '';
    const isCmsCoreStyle = WP_CORE_STYLE_ID.test(styleId) || (Boolean(options.cms) && /-inline-css$/i.test(styleId));
    let warnedSelectAppearance = false;
    let warnedPrematureInvalid = false;
    for (const ruleMatch of css.matchAll(/(?<![^{}])([^{}]+)\{(?=([^{}]*))/g)) {
      const selector = (ruleMatch[1] ?? '').trim();
      const body = ruleMatch[2] ?? '';
      if (
        !warnedSelectAppearance &&
        /(?:^|[\s>,:(])(?:\.select\b|select\b)/i.test(selector) &&
        /background-image\s*:/i.test(body) &&
        (/(?:^|[;\s])appearance\s*:\s*none\b/i.test(body) || /\bappearance-none\b/.test(body)) &&
        !/-webkit-appearance\s*:\s*none\b/i.test(body)
      ) {
        warnedSelectAppearance = true;
        report(
          'select-webkit-appearance',
          'warning',
          "Custom <select> chevron rule sets 'appearance: none' without '-webkit-appearance: none', causing double arrows in WebKitGTK.",
          styleNode.line,
          "Add '-webkit-appearance: none;' alongside 'appearance: none;' when styling a custom select chevron.",
        );
      }
      if (
        !isCmsCoreStyle &&
        !warnedPrematureInvalid &&
        /(?:^|[\s>+~,(])(?:input|select|textarea|\.(?:input|select|textarea))(?:\[[^\]]*\])*:invalid\b/i.test(selector)
      ) {
        warnedPrematureInvalid = true;
        report(
          'premature-css-invalid',
          'warning',
          "CSS ':invalid' triggers premature error styling before user interaction completes; use ':user-invalid' or Basecoat '[aria-invalid=\"true\"]'.",
          styleNode.line,
          "Replace ':invalid' with ':user-invalid' (Tailwind v4 'user-invalid:*') or Basecoat '[aria-invalid=\"true\"]'.",
        );
      }
      if (warnedSelectAppearance && (warnedPrematureInvalid || isCmsCoreStyle)) break;
    }
    const requiresBaseLayerReset = !isAstro || 'is:global' in styleNode.attrs;
    // Only a rule's selector list counts: ", Input," inside a font stack is not a reset.
    const preludes = unlayeredCss(css).match(/(?<![^{};])[^{};]+(?=\{)/g) ?? [];
    if (!isCmsCoreStyle && requiresBaseLayerReset && preludes.some(list => /(?:^|,)\s*(?:a|button|svg|input|select|textarea)\s*(?:,|$)/i.test(list))) {
      report(
        'unlayered-css-reset',
        'warning',
        'Unlayered element reset in <style> overrides Tailwind v4 @layer utilities and Basecoat components.',
        styleNode.line,
        'Wrap element resets inside @layer base { ... }.',
      );
    }
  }
  for (const script of assetScripts) {
    if (script.content) addDomHookClasses(script.content, localStyleClasses);
  }
  if (isScriptModule) {
    addDomHookClasses(code, localStyleClasses);
    if (hasUnsafeImeEnterSubmit(code)) {
      const enterIdx = code.search(/\.key\s*===\s*['"`]Enter['"`]/);
      const enterLine = enterIdx >= 0 ? code.slice(0, enterIdx).split(/\r?\n/).length : 1;
      report(
        'ime-unsafe-enter-submit',
        'warning',
        'Custom Enter keydown submit handler omits !event.isComposing, prematurely submitting active IME composition input.',
        enterLine,
        'Guard Enter keydown handlers with if (event.key === "Enter" && !event.isComposing && !event.shiftKey).',
      );
    }
  } else if (!options.cms) {
    for (const script of scripts) {
      if (script.content && hasUnsafeImeEnterSubmit(script.content)) {
        report(
          'ime-unsafe-enter-submit',
          'warning',
          'Custom Enter keydown submit handler omits !event.isComposing, prematurely submitting active IME composition input.',
          script.line,
          'Guard Enter keydown handlers with if (event.key === "Enter" && !event.isComposing && !event.shiftKey).',
        );
      }
    }
  }
  for (const script of scripts) {
    const content = script.content ?? '';
    if (!DARK_CLASS_JS.test(content)) continue;
    const key = [...content.matchAll(/localStorage\.(?:get|set)Item\(\s*['"`]([^'"`]+)['"`]/g)]
      .map(match => match[1]!)
      .find(name => name !== 'themeMode' && THEME_KEY.test(name));
    if (key) report('theme-storage-key', 'warning', `Theme persisted under "${key}", but basecoat.theme.set() uses "themeMode"; two resolvers drift apart.`, script.line, 'Read/write "themeMode" with one shared default, or call window.basecoat.theme.set().');
  }
  const hasDarkClassStrategy = Boolean(
    darkScript ||
    nodes.some(n => n.classes.some(c => utility(c) === 'dark')) ||
    nodes.some(n => n.tag === 'style' && /\.dark(?![\w-])/.test(n.content ?? ''))
  );
  for (const node of nodes) {
    if (node.tag === 'meta' && node.attrs.name?.toLowerCase() === 'color-scheme') {
      const content = node.attrs.content?.toLowerCase() ?? '';
      if (content.includes('dark') && hasDarkClassStrategy) {
        report(
          'theme-meta-color-scheme',
          'warning',
          '<meta name="color-scheme" content="light dark"> leaks dark OS scrollbars/controls into light mode when using class-based html.dark. Set color-scheme: light on :root and color-scheme: dark on .dark instead.',
          node.line,
          'Set color-scheme: light on :root and color-scheme: dark on .dark in CSS instead of using meta color-scheme.',
        );
      }
    }
  }

  // Check responsive obligations
  for (const node of nodes) {
    const bp = node.attrs['data-mobile-breakpoint'];
    if (bp) {
      // Find node or any descendants
      let hasResponsive = node.classes.some(c => c.startsWith(`${bp}:`));
      if (!hasResponsive) {
        for (const descendant of nodes) {
          if (descendant === node) continue;
          let p = descendant.parent;
          let isChild = false;
          while (p !== null) {
            if (nodes[p] === node) { isChild = true; break; }
            p = nodes[p]!.parent;
          }
          if (isChild && descendant.classes.some(c => c.startsWith(`${bp}:`))) {
            hasResponsive = true;
            break;
          }
        }
      }
      if (!hasResponsive) {
        report('missing-responsive-utility', 'warning', `Node declares data-mobile-breakpoint="${bp}" but neither it nor its descendants use ${bp}: utility classes.`, node.line, `Add responsive utilities like ${bp}:hidden or ${bp}:grid-cols-*.`);
      }
    }
  }

  let reportedDynamicAttributes = false;
  for (const node of nodes) {
    if (node.dynamic && !reportedDynamicAttributes) {
      reportedDynamicAttributes = true;
      report('dynamic-attributes', 'warning', 'Dynamic attributes cannot be checked completely; inspect their rendered classes and states.', node.line);
    }
    const classes = node.classes.map(utility);
    const seenPrimaryClasses = new Set(classes);
    const branchExtraClasses: string[] = [];
    const seenExtraClasses = new Set<string>();
    if (node.classBranches && node.classBranches.length > 1) {
      for (const branch of node.classBranches.slice(1)) {
        for (const rawTok of branch) {
          const tok = utility(rawTok);
          if (!seenPrimaryClasses.has(tok) && !seenExtraClasses.has(tok)) {
            seenExtraClasses.add(tok);
            branchExtraClasses.push(tok);
          }
        }
      }
    }
    const allNodeClasses = branchExtraClasses.length > 0 ? [...classes, ...branchExtraClasses] : classes;
    for (const cls of allNodeClasses) {
      if (TW3_DEPRECATED_UTILITY.test(cls)) {
        report(
          'tailwind-v3-deprecated',
          'error',
          `Deprecated Tailwind v3 utility '${cls}' is forbidden in Tailwind v4.`,
          node.line,
          tw3AutoFix(cls),
        );
      }
    }

    if (options.checkLegacySyntax || options.enforceFsm) {
      for (const [primitive, contract] of INTERACTIVE_PRIMITIVES) {
        if (
          classes.includes(primitive) &&
          !(primitive === 'select' && node.tag === 'select') &&
          !(primitive === 'accordion' && node.tag === 'section')
        ) {
          const hasState =
            node.attrs['data-state'] !== undefined ||
            node.attrs['data-fsm-state'] !== undefined;
          if (!hasState) {
            report(
              'fsm-data-state-missing',
              options.enforceFsm ? 'error' : 'warning',
              `Interactive '${primitive}' primitive is missing explicit data-state / FSM binding.`,
              node.line,
              `Add data-state="${contract.defaultState}" data-fsm-recipe="${contract.recipe}" data-fsm-state="${contract.defaultState}".`,
            );
          }
        }
      }
    }
    const isSubcard =
      (classes.includes('card') || classes.includes('ui-card')) &&
      (node.attrs['data-variant'] === 'subcard' ||
        node.attrs['variant'] === 'subcard' ||
        node.attrs['data-role'] === 'subcard' ||
        classes.includes('card-compact') ||
        classes.includes('subcard'));
    if (classes.includes('card') || classes.includes('ui-card')) {
      if (classes.includes('max-w-prose')) {
        report(
          'card-max-w-prose',
          'warning',
          "Basecoat '.card' sets text-xs/relaxed (12px), so 'max-w-prose' (65ch) directly on .card collapses card width to ~446px.",
          node.line,
          "Move 'max-w-prose' to an inner prose child (e.g. <div class=\"typeset max-w-prose\">) or remove .card.",
        );
      }
      if (!isSubcard) {
        let parent = node.parent;
        while (parent !== null) {
          const ancestor = nodes[parent]!;
          const ancestorClasses = ancestor.classes.map(utility);
          const isCanvas =
            ancestor.attrs['data-role'] === 'canvas' || ancestor.attrs['data-macro'] === 'canvas';
          if (
            !isCanvas &&
            ancestorClasses.some(value => value === 'card' || value === 'ui-card')
          ) {
            report(
              'nested-cards',
              'warning',
              'Cards inside cards are discouraged. Use a flat section, list or divider, or mark with data-variant="subcard" or card-compact.',
              node.line,
              'Add data-variant="subcard", class "card-compact", or replace inner card with a section/divider.',
            );
            break;
          }
          if (ancestorClasses.some(value => ['dialog', 'alert-dialog', 'sheet', 'drawer', 'popover'].includes(value))) {
            report(
              'surface-double-framing',
              'warning',
              'Avoid placing .card inside an already-framed overlay surface (.dialog, .sheet, .drawer, .popover).',
              node.line,
              'Use flat sections or dividers inside overlay surfaces.',
            );
            break;
          }
          parent = ancestor.parent;
        }

        if (node.parent !== null) {
          const parentNode = nodes[node.parent]!;
          const siblings = nodes.filter(n => n.parent === node.parent);
          const parentClasses = parentNode.classes.map(utility);
          if (
            siblings.length === 1 &&
            (parentNode.tag === 'div' || parentNode.tag === 'section') &&
            parentClasses.some(c => c === 'border' || c === 'border-border' || c === 'ring-1' || c === 'ring-2')
          ) {
            report(
              'surface-double-framing',
              'warning',
              'Single-child wrapper around .card adds duplicate border/ring surface framing.',
              node.line,
              'Remove outer border/ring classes from the wrapper around .card.',
            );
          }
        }

        const hasRingUtility = classes.some(
          c => c === 'ring' || c === 'ring-1' || c === 'ring-2' || c === 'ring-border',
        );
        if (hasRingUtility) {
          report(
            'surface-double-framing',
            'warning',
            'The .card component already provides a 1px ring shadow; extra ring-* utilities double-frame the surface.',
            node.line,
            'Remove extra ring-* utilities from .card.',
          );
        }

        const hasBorderUtility = classes.some(
          c => (c === 'border' || c === 'border-border' || c.startsWith('border-[')) && c !== 'border-0' && c !== 'border-none'
        );
        if (hasBorderUtility) {
          report(
            'card-double-border',
            'error',
            'The .card component inherently provides a 1px ring shadow (in Vega pack). Adding border utilities creates an ugly thick 2px double border.',
            node.line,
            'Remove the border utilities (e.g. border, border-border) from the .card element.',
          );
        }
      }
    }

    if (node.classBranches && node.classBranches.length > 1 && !(classes.includes('card') || classes.includes('ui-card'))) {
      let reportedBranchCardProse = false;
      let reportedBranchCardBorder = false;
      for (const branch of node.classBranches.slice(1)) {
        const bClasses = branch.map(utility);
        if (!bClasses.includes('card') && !bClasses.includes('ui-card')) continue;
        const branchSubcard =
          node.attrs['data-variant'] === 'subcard' ||
          node.attrs['variant'] === 'subcard' ||
          node.attrs['data-role'] === 'subcard' ||
          bClasses.includes('card-compact') ||
          bClasses.includes('subcard');
        if (!reportedBranchCardProse && bClasses.includes('max-w-prose')) {
          reportedBranchCardProse = true;
          report(
            'card-max-w-prose',
            'warning',
            "Basecoat '.card' sets text-xs/relaxed (12px), so 'max-w-prose' (65ch) directly on .card collapses card width to ~446px.",
            node.line,
            "Move 'max-w-prose' to an inner prose child (e.g. <div class=\"typeset max-w-prose\">) or remove .card.",
          );
        }
        if (!branchSubcard && !reportedBranchCardBorder) {
          const branchBorder = bClasses.some(
            c => (c === 'border' || c === 'border-border' || c.startsWith('border-[')) && c !== 'border-0' && c !== 'border-none',
          );
          if (branchBorder) {
            reportedBranchCardBorder = true;
            report(
              'card-double-border',
              'error',
              'The .card component inherently provides a 1px ring shadow (in Vega pack). Adding border utilities creates an ugly thick 2px double border.',
              node.line,
              'Remove the border utilities (e.g. border, border-border) from the .card element.',
            );
          }
        }
      }
    }

    const isHeaderLandmark =
      node.tag === 'header' ||
      classes.includes('page-header') ||
      node.attrs['data-role'] === 'header' ||
      node.attrs['role'] === 'banner';
    if (isHeaderLandmark && classes.includes('h-16')) {
      report(
        'oversized-header',
        'warning',
        'Dashboard headers and app bars should be compact and balanced (shadcn aesthetic). h-16 is generally too tall for a data-dense UI.',
        node.line,
        'Change h-16 to h-12 or h-14.',
      );
    }

    if (options.checkLegacySyntax || options.enforceFsm) {
      if (node.tag === 'table' || (classes.includes('table') && node.tag !== 'div')) {
        let p = node.parent;
        let hasOverflow = false;
        while (p !== null) {
          const parentNode = nodes[p]!;
          if (parentNode.classes.map(utility).some(c => c === 'overflow-x-auto' || c === 'overflow-auto' || c === 'table-container' || c === 'typeset-scroll' || c === 'table-wrap' || c === 'table-wrapper')) {
            hasOverflow = true;
            break;
          }
          p = parentNode.parent;
        }
        if (!hasOverflow && isScriptModule && node.parent === null) {
          hasOverflow = nodes.some(n =>
            n.classes
              .map(utility)
              .some(c => c === 'overflow-x-auto' || c === 'overflow-auto' || c === 'table-container' || c === 'typeset-scroll' || c === 'table-wrap' || c === 'table-wrapper'),
          );
        }
        if (!hasOverflow) {
          report(
            'table-overflow-wrapper',
            'warning',
            'Data <table> is missing an overflow-x-auto wrapper container.',
            node.line,
            'Wrap <table> in <div class="overflow-x-auto"> to prevent mobile overflow.',
          );
        }
      }

      const hasLargeText = classes.some(c => /^text-[2-5]xl$/.test(c));
      const directText = (node.textContent ?? '').replace(/\{[^{}]*\}/g, '').trim();
      // The length guard keeps the backtracking regex off long whitespace runs.
      const isKpiNumeral = directText.length > 0 && directText.length <= 40 && KPI_NUMERIC_TEXT.test(directText);
      if (hasLargeText && isKpiNumeral && !hasTabularNumsInAncestry(node, nodes)) {
        report(
          'kpi-metric-tabular-nums',
          'warning',
          'KPI metric numeral is missing tabular-nums for digit alignment.',
          node.line,
          'Add "tabular-nums" to the metric value class list.',
        );
      }

      if ((node.tag === 'td' || node.tag === 'th') && classes.includes('tabular-nums')) {
        const isRightAligned = classes.some(c => c === 'text-right' || c === 'text-end');
        if (!isRightAligned) {
          report(
            'table-numeric-alignment',
            'warning',
            'Numeric table cell with tabular-nums should be right-aligned.',
            node.line,
            'Add "text-right" (or "text-end") to numeric table column header and cells.',
          );
        }
      }
    }
    for (const token of allNodeClasses) {
      if (LEGACY_COMPAT_CLASSES.has(token)) {
        report(
          'legacy-compat-class',
          'warning',
          `Pre-1.0 legacy class '${token}' belongs to basecoat-css/compat; migrate to Basecoat 1.5.2 data-variant/data-size attributes.`,
          node.line,
          'Replace legacy modifier classes with .btn/.badge/.alert and data-variant/data-size.',
        );
      }
      if (
        COMPONENT_FAMILY.test(token) &&
        !BASECOAT_CLASSES.has(token) &&
        !TAILWIND_OVERLAP.test(token) &&
        !ITEM_ANATOMY_CLASSES.has(token) &&
        !CURATED_COMPOSITION_CLASSES.has(token) &&
        !localStyleClasses.has(token) &&
        !(options.cms && CMS_ALLOWED_CLASSES.test(token)) &&
        !(hasCompatImport && LEGACY_COMPAT_CLASSES.has(token))
      ) {
        const migrationHint = DAISYUI_MIGRATION_HINTS[token];
        report(
          'invalid-basecoat-class',
          'error',
          migrationHint
            ? `Unknown Basecoat class ${token} (DaisyUI relic). ${migrationHint}`
            : `Unknown Basecoat class ${token}; use the current component anatomy and data-variant/data-size attributes. Custom project classes should use a separate namespace.`,
          node.line,
          migrationHint,
        );
      }
      const spacing = /^(-?)(gap(?:-[xy])?|space-[xy]|[mp][trblxyse]?)-(.+)$/.exec(token);
      if (spacing) {
        const [, negative, family, value] = spacing;
        const isSpacingValue =
          /^(?:\d+(?:\.\d+)?|px|auto|full|screen|\[[^\]]+\])$/.test(value!) ||
          (family!.startsWith('space-') && value === 'reverse' && !negative);
        const allowedAuto = family!.startsWith('m') && value === 'auto' && !negative;
        const microAllowed =
          densityProfile === 'compact' &&
          !negative &&
          MICRO_SPACING.has(value!);
        const sidebarOffsetAllowed =
          !negative &&
          ['16', '20', '24', '56', '60', '64', '72', '80'].includes(value!) &&
          /^[mp][selr]$/.test(family!);
        const hairlineOverlapAllowed =
          negative === '-' &&
          value === 'px' &&
          /^m[tblrxyse]?$/.test(family!);
        if (isSpacingValue && (!spacingSteps.has(value!) || !!negative) && !allowedAuto && !microAllowed && !sidebarOffsetAllowed && !hairlineOverlapAllowed) {
          if (!semanticMappings) {
            const allowed = [...spacingSteps].join(', ');
            report(
              'spacing-rhythm',
              'warning',
              `Use ${allowed} spacing steps; replace ${token}. Margin auto is allowed for alignment.`,
              node.line,
            );
          }
        }
      }
      if (/^(?:bg-(?:gradient|linear|radial|conic)(?:-|$)|bg-\[.*gradient\(|(?:from|via|to)-)/.test(token)) report('random-gradient', 'warning', `Remove decorative gradient utility ${token}; use a neutral surface and hierarchy.`, node.line);

      // Semantic validation: check for hardcoded utilities that have semantic equivalents
      if (semanticMappings) {
        const semanticUtility = semanticMappings.byToken.get(token);
        if (semanticUtility) {
          report(
            'semantic-token-as-utility',
            'error',
            `Semantic token '${token}' is an identity, not an executable Tailwind utility.`,
            node.line,
            `Use approved utility '${semanticUtility}' in class and keep '${token}' in design metadata.`,
            { semanticToken: token, approvedUtility: semanticUtility },
          );
          continue;
        }
        const semanticViolation = checkSemanticViolation(token, semanticMappings);
        if (semanticViolation) {
          report(
            'semantic-token-available',
            'info',
            semanticViolation.message,
            node.line,
            semanticViolation.repair,
            {
              semanticToken: semanticViolation.semanticToken,
              approvedUtility: semanticViolation.approvedUtility,
            },
          );
        }
        if (SEMANTIC_TOKEN.test(token) && !semanticMappings.byToken.has(token)) {
          report(
            'semantic-token-invalid',
            'error',
            `Semantic token '${token}' is not defined by profile '${options.semanticProfile}'.`,
            node.line,
            'Use an approved utility from get_rhythm_rules and keep its token ID in design metadata.',
          );
        }
        const hardcodedSpacing = semanticMappings.byToken.has(token)
          ? null
          : /^-?(?:gap(?:-[xy])?|space-[xy]|[mp][trblxyse]?)-(.+)$/.exec(token);
        if (hardcodedSpacing && hardcodedSpacing[1] !== '0' && hardcodedSpacing[1] !== 'auto' && !semanticMappings.byUtility.has(token)) {
          const val = hardcodedSpacing[1]!;
          const isMicroCompact = densityProfile === 'compact' && MICRO_SPACING.has(val);
          const isSidebarOffset = ['60', '64', '72'].includes(val) && !token.startsWith('-') && /^[mp][selr]-(?:60|64|72)$/.test(utility(token));
          if (!spacingSteps.has(val) && !isMicroCompact && !isSidebarOffset) {
            const allowed = [...spacingSteps].join(', ');
            report(
              'semantic-hardcoded-spacing',
              'warning',
              `Hardcoded spacing utility '${token}' is outside the selected semantic profile '${options.semanticProfile}'. Use approved steps (${allowed}) from get_rhythm_rules.`,
              node.line,
              'Choose a spacing or density mapping from get_rhythm_rules and apply its approved utility.',
            );
          }
        }
        if (TYPOGRAPHY_UTILITY.test(token) && !semanticMappings.byToken.has(token) && !semanticMappings.byUtility.has(token)) {
          report(
            'semantic-hardcoded-typography',
            'warning',
            `Hardcoded typography utility '${token}' is outside the selected semantic profile.`,
            node.line,
            'Choose a typography mapping from get_rhythm_rules and apply its approved utility.',
          );
        }
        if (isColorUtility(token) && !semanticMappings.byToken.has(token) && !semanticMappings.byUtility.has(token) && !/-(?:transparent|current|inherit)$/.test(token)) {
          report(
            'semantic-hardcoded-color',
            'warning',
            `Hardcoded color utility '${token}' is outside the selected semantic profile.`,
            node.line,
            'Choose a surface or border mapping from get_rhythm_rules and apply its approved utility.',
          );
        }
      }
      if (ARBITRARY_COLOR.test(token)) {
        report(
          'arbitrary-color',
          'error',
          `Arbitrary color utility '${token}' bypasses the approved theme.`,
          node.line,
          'Replace it with a semantic surface, text, or border token.',
        );
      }
      if (ARBITRARY_DIMENSION.test(token)) {
        report(
          'arbitrary-dimension',
          'error',
          `Arbitrary sizing utility '${token}' violates the 4px/8px optical rhythm scale.`,
          node.line,
          'Replace arbitrary bracket dimensions with standard Tailwind v4 spacing/sizing utilities (e.g. w-40, w-80, max-w-md, h-12, p-6).',
        );
      }
    }

    // --- WCAG 2.1 & APCA Semantic Token Contrast Validation ---
    const restingClasses = node.classes.filter(isRestingLightUtility).map(utility);
    const textColorInfo = restingClasses.map(c => parseSemanticColorToken(c, 'text')).find(Boolean) ?? null;
    let effectiveBg: { token: string; alpha: number } | null = null; // secret-scan: ignore (CSS colour token)
    if (textColorInfo) {
      let background: ReturnType<typeof restingBackground> = null;
      for (let p: number | null = node.index; p !== null && !background; p = nodes[p]!.parent) {
        background = restingBackground(nodes[p]!);
      }
      // With no declared background, light text most likely sits on component CSS (.btn, .badge).
      const isLightText = /^(?:white|background|(?!muted-)[\w-]+-foreground)$/.test(textColorInfo.token);
      if (background !== 'unknown') {
        effectiveBg = background ?? (isLightText ? null : { token: 'background', alpha: 1 }); // secret-scan: ignore (CSS colour token)
      }
    }
    if (effectiveBg && textColorInfo) {
      const rawBgLum = SEMANTIC_TOKEN_LUMINANCE_LIGHT[effectiveBg.token]!;
      const bgSrgb = effectiveBg.alpha < 1
        ? luminanceToSrgbChannel(rawBgLum) * effectiveBg.alpha + 1.0 * (1 - effectiveBg.alpha)
        : luminanceToSrgbChannel(rawBgLum);
      const bgLum = effectiveBg.alpha < 1 ? srgbChannelToLuminance(bgSrgb) : rawBgLum;
      const rawTextLum = SEMANTIC_TOKEN_LUMINANCE_LIGHT[textColorInfo.token]!;
      const textSrgb = textColorInfo.alpha < 1
        ? luminanceToSrgbChannel(rawTextLum) * textColorInfo.alpha + bgSrgb * (1 - textColorInfo.alpha)
        : luminanceToSrgbChannel(rawTextLum);
      const blendedTextLum = textColorInfo.alpha < 1 ? srgbChannelToLuminance(textSrgb) : rawTextLum;
      const ratio = wcagContrastRatio(bgLum, blendedTextLum);
      const lc = Math.abs(apcaContrastLc(blendedTextLum, bgLum));
      const isLargeText = restingClasses.some(c => /^text-(?:lg|xl|[2-9]xl)$/.test(c)) || /^h[1-3]$/.test(node.tag);
      const minRatio = isLargeText ? 3.0 : 4.5;
      const minLc = isLargeText ? 45 : 60;
      if (ratio < minRatio || lc < minLc) {
        const suggested = EXPECTED_FOREGROUND_FOR_BG[effectiveBg.token] ?? 'text-foreground';
        report(
          'color-contrast-wcag',
          'error',
          `Insufficient contrast between 'bg-${effectiveBg.token}${effectiveBg.alpha < 1 ? `/${Math.round(effectiveBg.alpha * 100)}` : ''}' and 'text-${textColorInfo.token}${textColorInfo.alpha < 1 ? `/${Math.round(textColorInfo.alpha * 100)}` : ''}' (WCAG ${ratio}:1 < ${minRatio}:1, APCA Lc ${lc} < ${minLc}).`,
          node.line,
          `Pair 'bg-${effectiveBg.token}' with '${suggested}' to satisfy WCAG 2.1 AA and APCA contrast.`,
        );
      }
    }

    if (classes.includes('btn')) {
      const variant = node.attrs['data-variant'];
      const size = node.attrs['data-size'];
      if (variant !== undefined && variant !== '{dynamic}' && !VARIANTS.has(variant)) report('button-variant', 'error', `Unknown button data-variant ${JSON.stringify(variant)}. Use default, primary, secondary, outline, ghost, destructive or link.`, node.line);
      if (size !== undefined && size !== '{dynamic}' && !SIZES.has(size)) report('button-size', 'error', `Unknown button data-size ${JSON.stringify(size)}. Use xs, sm, default, lg, icon, icon-xs, icon-sm or icon-lg.`, node.line);
    }
    if (
      (node.tag === 'fieldset' || classes.includes('fieldset')) &&
      classes.includes('items-center') &&
      !node.classes.some(c => /(?:^|:)(?:flex-row|grid)$/.test(c))
    ) {
      report(
        'fieldset-items-center',
        'warning',
        "Basecoat '.fieldset' defaults to flex-col; 'items-center' without 'flex-row' horizontally centers form labels and inputs.",
        node.line,
        "Remove 'items-center' from .fieldset, or add 'flex-row' for an inline control bar.",
      );
    }
    if (
      node.attrs.role === 'group' &&
      node.parent !== null &&
      nodes[node.parent]!.classes.map(utility).includes('field') &&
      classes.includes('flex-wrap') &&
      !node.classes.some(c => /(?:^|:)(?:flex-row|flex-col|grid)$/.test(c))
    ) {
      report(
        'field-role-group-direction',
        'warning',
        "Basecoat '.field > [role=\"group\"]' sets flex-direction: column; '.flex.flex-wrap' without 'flex-row' stacks group items vertically.",
        node.line,
        "Add 'flex-row' (e.g. class=\"flex flex-row flex-wrap items-center gap-2\") or 'flex-col' explicitly.",
      );
    }
    const isMultiColGridBar =
      classes.includes('grid') && node.classes.some(c => /(?:^|:)grid-cols-(?!1$)/.test(c));
    if ((classes.includes('flex') && !classes.includes('flex-col')) || classes.includes('input-group') || isMultiColGridBar) {
      const directChildren = nodes.filter(n => n.parent === node.index);
      const siblingInputs = directChildren.filter(child => {
        const cClasses = child.classes.map(utility);
        return (
          (child.tag === 'input' && child.attrs.type !== 'hidden' && child.attrs.type !== 'checkbox' && child.attrs.type !== 'radio') ||
          child.tag === 'select' ||
          cClasses.includes('input') ||
          cClasses.includes('select')
        );
      });
      const inputHeight = siblingInputs
        .map(child => child.classes.map(utility).find(c => /^h-(8|9|10|11|12)$/.test(c)))
        .find((h): h is string => Boolean(h));
      if (inputHeight) {
        for (const child of directChildren) {
          const cClasses = child.classes.map(utility);
          if (child.tag !== 'button' && !cClasses.includes('btn')) continue;
          const btnVariant = child.attrs['data-variant'];
          const btnSize = child.attrs['data-size'];
          if (btnSize?.startsWith('icon')) continue;
          const btnHeight = cClasses.find(c => /^h-(6|7|8|9|10|11|12)$/.test(c));
          if (btnHeight && btnHeight !== inputHeight) {
            report(
              'inline-control-height-mismatch',
              'warning',
              `Inline button height '${btnHeight}' mismatches sibling form control '${inputHeight}'.`,
              child.line,
              `Match the button height to '${inputHeight}' or use aligned data-size.`,
            );
          } else if (
            !btnHeight &&
            options.stylePack === 'mira' &&
            btnVariant !== 'ghost' &&
            btnVariant !== 'link'
          ) {
            if (inputHeight === 'h-8' && btnSize !== 'lg') {
              report(
                'inline-control-height-mismatch',
                'warning',
                `In Mira pack, default 28px button height diverges from sibling 'h-8' (32px) form control.`,
                child.line,
                `Add 'h-8' or data-size="lg" (32px in Mira) so controls align vertically.`,
              );
            } else if (inputHeight === 'h-9' || inputHeight === 'h-10') {
              report(
                'inline-control-height-mismatch',
                'warning',
                `In Mira pack, button without '${inputHeight}' (${btnSize === 'lg' ? 'data-size="lg" is 32px' : 'default is 28px'}) diverges from sibling '${inputHeight}' form control.`,
                child.line,
                `Add '${inputHeight}' explicitly on the button so inline controls align vertically.`,
              );
            }
          }
        }
      }
    }
    if (
      node.tag === 'li' &&
      node.parent !== null &&
      nodes[node.parent]!.classes.map(utility).some(c => c === 'grid' || c === 'list-grid') &&
      !classes.includes('min-w-0') &&
      !classes.includes('overflow-hidden')
    ) {
      const hasTruncateDescendant = nodes.some(candidate => {
        if (!candidate.classes.map(utility).includes('truncate')) return false;
        let ptr = candidate.parent;
        while (ptr !== null) {
          if (nodes[ptr] === node) return true;
          ptr = nodes[ptr]!.parent;
        }
        return false;
      });
      if (hasTruncateDescendant) {
        report(
          'grid-child-min-w-0',
          'warning',
          "Grid item <li> contains truncated flex content without 'min-w-0', risking horizontal mobile overflow.",
          node.line,
          "Add 'min-w-0' to the grid item <li> (e.g. class=\"list-none min-w-0\").",
        );
      }
    }

    if (
      node.classes.includes('hidden') &&
      node.attrs.role !== 'tooltip' &&
      !('hidden' in node.attrs)
    ) {
      if (
        node.classes.some(c => /^flex-(?:col|row)(?:-reverse)?$/.test(c)) &&
        !node.classes.some(c => /(?:^|:)(?:inline-)?(?:flex|grid)$/.test(c))
      ) {
        report(
          'hidden-display-conflict',
          'warning',
          "Element combines 'hidden' with flex direction without 'flex'; removing 'hidden' in JS leaves display:block and collapses gap/direction.",
          node.line,
          "Add 'flex' alongside 'hidden' (e.g. class=\"hidden flex flex-col gap-6\"); Tailwind '.hidden' overrides '.flex' until removed.",
        );
      } else if (
        node.classes.some(c => /^grid-cols-/.test(c)) &&
        !node.classes.some(c => /(?:^|:)(?:inline-)?grid$/.test(c))
      ) {
        report(
          'hidden-display-conflict',
          'warning',
          "Element combines 'hidden' with 'grid-cols-*' without 'grid'; removing 'hidden' in JS leaves display:block.",
          node.line,
          "Add 'grid' alongside 'hidden' (e.g. class=\"hidden grid grid-cols-2 gap-4\").",
        );
      }
    }

    if (
      node.tag === 'select' &&
      typeof node.attrs.onchange === 'string' &&
      /(?:\.submit\s*\(|(?:window\.|document\.)?location\b)/i.test(node.attrs.onchange)
    ) {
      report(
        'a11y-select-onchange-submit',
        'warning',
        '<select onchange="..."> auto-submits or navigates on keyboard ArrowDown/type-ahead (WCAG 3.2.2 On Input), dropping focus.',
        node.line,
        'Remove onchange auto-submit from <select> and pair it with an explicit visible submit <button class="btn h-9">.',
      );
    }

    if (
      node.tag === 'a' &&
      node.classes.some(c => /(?:^|:)(?:after|before):inset-0$/.test(c)) &&
      !(node.textContent ?? '').trim() &&
      !nodes.some(child => child.parent === node.index)
    ) {
      report(
        'a11y-empty-stretched-link',
        'warning',
        'Empty stretched-link <a> with after:inset-0 collapses its focus ring and duplicates heading readout when paired with sibling text.',
        node.line,
        'Place the visible title text directly inside <a class="after:absolute after:inset-0 rounded-sm focus-ring">Title</a> instead of an empty sibling <a>.',
      );
    }

    if (
      classes.includes('flex-wrap') &&
      classes.some(c => /^gap-(?:0|0\.5|1|1\.5|2)$|^gap-y-(?:0|0\.5|1|1\.5|2)$/.test(c)) &&
      !classes.some(c => /^gap-y-(?:2\.5|[3-9]|\d{2})/.test(c))
    ) {
      for (const child of nodes) {
        if (child.parent !== node.index) continue;
        const childClasses = child.classes.map(utility);
        if (!childClasses.includes('touch-target-44')) continue;
        const hasSmallHeight =
          child.attrs['data-size'] === 'xs' ||
          child.attrs['data-size'] === 'sm' ||
          childClasses.some(c => /^h-[567]$/.test(c));
        const hasSafeHeight = childClasses.some(c => /^h-(?:8|9|10|11|12)$/.test(c));
        if (hasSmallHeight && !hasSafeHeight) {
          report(
            'a11y-touch-target-wrap-overlap',
            'warning',
            "Wrapped '.touch-target-44' chip (< 32px tall) inside a <= 8px 'gap-2' row overhangs >= 10px vertically and steals taps from adjacent rows.",
            child.line,
            'Size wrapped .touch-target-44 chips to 32px (h-8 or Mira data-size="lg") so 6px overhang < 8px gap, or raise row gap to gap-y-2.5+.',
          );
          break;
        }
      }
    }

    if (node.attrs.role === 'listbox') {
      const descendants = nodes.filter(candidate => {
        if (candidate === node) return false;
        let ptr = candidate.parent;
        while (ptr !== null) {
          if (nodes[ptr] === node) return true;
          ptr = nodes[ptr]!.parent;
        }
        return false;
      });
      if (descendants.length > 0 && !descendants.some(d => d.attrs.role === 'option' || d.tag === 'option')) {
        report(
          'a11y-listbox-missing-options',
          'error',
          'Element with role="listbox" contains static child elements without role="option" (critical ARIA required-children violation).',
          node.line,
          'Assign role="option" (with aria-selected) to option items, or replace role="listbox" with role="status" / a standard group of buttons.',
        );
      }
    }

    if (
      node.tag === 'label' &&
      typeof node.attrs.title === 'string' &&
      node.attrs.title !== '{dynamic}' &&
      node.attrs.title.trim().length > 0 &&
      node.attrs.tabindex === undefined
    ) {
      report(
        'a11y-label-title-only-hint',
        'warning',
        'Non-focusable <label title="..."> hides field requirements in a hover-only tooltip invisible to touch and keyboard users.',
        node.line,
        'Move <label title="..."> requirements into a visible <p id="...-help" class="text-xs text-muted-foreground"> referenced by aria-describedby.',
      );
    }
    if (isPrimary(node)) {
      const group = primaryByParent.get(node.parent) ?? [];
      group.push(node); primaryByParent.set(node.parent, group);
    }
    // These components have dedicated Basecoat 1.5.2 JS controllers; native dialog/alert-dialog use application JS.
    for (const component of [
      'tabs', 'accordion', 'select', 'combobox', 'dropdown-menu', 'popover', 'sidebar',
      'drawer', 'command', 'toast', 'range', 'input-otp', 'menubar', 'navigation-menu',
      'context-menu', 'resizable', 'date-picker',
    ]) {
      if (component === 'tabs' && node.tag === 'nav' && node.attrs.role !== 'tablist') {
        const hasTablistDescendant = nodes.some(n => {
          if (n.attrs.role !== 'tablist') return false;
          let ptr = n.parent;
          while (ptr !== null) {
            if (nodes[ptr] === node) return true;
            ptr = nodes[ptr]!.parent;
          }
          return false;
        });
        if (!hasTablistDescendant) continue;
      }
      if (component === 'accordion' && classes.includes('accordion') && usesNativeAccordionHtml(node)) continue;
      if (component === 'range' && hasCustomRangeController) continue;
      const isRangeInput = component === 'range' && node.tag === 'input' && node.attrs.type?.toLowerCase() === 'range';
      if ((classes.includes(component) || (component === 'range' && classes.includes('slider')) || isRangeInput) && !(component === 'select' && node.tag === 'select') && !required.has(component)) required.set(component, node.line);
    }
    // Basecoat 1.5.2 .sheet uses the drawer controller (basecoat-css/drawer).
    if (classes.includes('sheet') && !required.has('drawer')) {
      required.set('drawer', node.line);
    }
    // Carousel and code-block only require JS when interactive button controls are inside them.
    if (classes.includes('carousel') && !required.has('carousel')) {
      const hasCarouselButtons = nodes.some(n => {
        if (n.tag !== 'button') return false;
        let ptr = n.parent;
        while (ptr !== null) {
          if (nodes[ptr] === node) return true;
          ptr = nodes[ptr]!.parent;
        }
        return false;
      });
      if (hasCarouselButtons) required.set('carousel', node.line);
    }
    if (classes.includes('code-block') && !required.has('code-block')) {
      const hasCopyButton = nodes.some(n => {
        if (n.tag !== 'button') return false;
        let ptr = n.parent;
        while (ptr !== null) {
          if (nodes[ptr] === node) return true;
          ptr = nodes[ptr]!.parent;
        }
        return false;
      });
      if (hasCopyButton) required.set('code-block', node.line);
    }

    // --- Accessibility (a11y) structural heuristics for generated macros ---
    if (node.tag === 'form') {
      let ancPtr = node.parent;
      while (ancPtr !== null) {
        if (nodes[ancPtr]!.tag === 'form') {
          report(
            'a11y-nested-form',
            'error',
            'Nested <form> inside <form> is invalid HTML5; browsers drop inner forms and corrupt submission.',
            node.line,
            'Unnest <form> elements or associate external controls via form="<form-id>".',
          );
          break;
        }
        ancPtr = nodes[ancPtr]!.parent;
      }
    }
    if (/^h[1-6]$/.test(node.tag) || node.attrs.role?.toLowerCase() === 'heading') {
      let ancPtr = node.parent;
      while (ancPtr !== null) {
        if (nodes[ancPtr]!.tag === 'summary') {
          report(
            'a11y-heading-in-summary',
            'warning',
            'Heading inside <summary> loses heading semantics in JAWS/TalkBack (summary exposes role="button").',
            node.line,
            'Style <summary> text directly with font-medium and place a group heading (<h2>) above the <details>/accordion.',
          );
          break;
        }
        ancPtr = nodes[ancPtr]!.parent;
      }
    }
    if (
      node.tag === 'dialog' &&
      (node.attrs.role?.toLowerCase() === 'dialog' || node.attrs['aria-modal'] !== undefined)
    ) {
      report(
        'a11y-redundant-dialog-aria',
        'warning',
        'Native <dialog> already provides modal dialog semantics via showModal() / command="show-modal"; omit role="dialog" and aria-modal.',
        node.line,
        'Remove role="dialog" and aria-modal from native <dialog> (add closedby="any" for zero-JS light-dismiss if desired).',
      );
    }
    if (node.tag === 'a' || node.tag === 'button') {
      let ancPtr = node.parent;
      while (ancPtr !== null) {
        const ancTag = nodes[ancPtr]!.tag;
        if (ancTag === 'a' || ancTag === 'button') {
          report(
            'a11y-nested-interactive',
            'error',
            `Interactive <${node.tag}> must not be nested inside <${ancTag}>; invalid HTML5 nesting breaks DOM and focus.`,
            node.line,
            `Keep <${node.tag}> as a sibling (for example using an after:absolute after:inset-0 stretched link with relative z-10 on secondary actions).`,
          );
          break;
        }
        ancPtr = nodes[ancPtr]!.parent;
      }
    }
    if (node.tag === 'img' && node.attrs.alt === undefined) {
      report('a11y-img-alt', 'warning', 'Image is missing an alt attribute. Provide alt="" for decorative images or a description for meaningful ones.', node.line);
    }
    if (node.tag === 'button' || node.attrs.role === 'button') {
      const hasAriaLabel = node.attrs['aria-label'] || node.attrs['aria-labelledby'];
      const isIconSize = node.attrs['data-size'] && node.attrs['data-size']!.startsWith('icon');
      if (isIconSize && !hasAriaLabel) {
        report('a11y-button-icon-label', 'error', 'Icon button must have an aria-label for screen readers.', node.line);
      }
    }
    if (node.tag === 'nav' || node.tag === 'aside') {
      const hasAriaLabel = node.attrs['aria-label'] || node.attrs['aria-labelledby'];
      if (!hasAriaLabel) {
        report('a11y-landmark-label', 'warning', `The <${node.tag}> landmark should have an aria-label or aria-labelledby to distinguish it from other landmarks.`, node.line);
      }
    }
    if (node.tag === 'input' && !['hidden', 'submit', 'button', 'reset'].includes(node.attrs.type?.toLowerCase() || '')) {
      const hasId = !!node.attrs.id;
      const hasAriaLabel = node.attrs['aria-label'] || node.attrs['aria-labelledby'];
      let isInsideLabel = false;
      let p = node.parent;
      while (p !== null) {
        if (nodes[p]!.tag === 'label') { isInsideLabel = true; break; }
        p = nodes[p]!.parent;
      }
      if (!hasId && !hasAriaLabel && !isInsideLabel) {
        report('a11y-input-label', 'warning', 'Input field should have an id (to bind with <label for="id">), an aria-label, or be nested inside a <label>.', node.line);
      }
    }

    if (options.checkLegacySyntax || options.enforceFsm) {
      const isInteractive =
        node.tag === 'button' ||
        node.tag === 'input' ||
        node.tag === 'select' ||
        node.tag === 'textarea' ||
        (node.tag === 'a' && node.attrs.href !== undefined) ||
        node.attrs.role === 'button';
      if (isInteractive) {
        const hasOutlineNone = classes.some(c => c === 'outline-none' || c === 'focus:outline-none');
        const hasFocusRing = classes.some(c => c.includes('ring') || c.includes('focus-visible:outline-') || c.includes('focus:outline-'));
        if (hasOutlineNone && !hasFocusRing) {
          report(
            'a11y-focus-ring',
            'warning',
            'Removing default outline with outline-none without a focus-visible ring impairs keyboard accessibility.',
            node.line,
            'Add "focus-visible:ring-2 focus-visible:ring-ring" or remove "outline-none".',
          );
        }
      }
    }

    // --- ARIA Expanded / Controls Binding Check ---
    if (node.attrs['aria-expanded'] !== undefined) {
      const controlsId = node.attrs['aria-controls']?.trim();
      let insideManagedController = false;
      let p: number | null = node.index;
      while (p !== null) {
        const anc: HtmlNode = nodes[p]!;
        const ancClasses = anc.classes.map(utility);
        if (
          anc.tag === 'details' ||
          anc.tag === 'dialog' ||
          ancClasses.some((c: string) => ['dropdown-menu', 'popover', 'select', 'combobox', 'accordion', 'sidebar'].includes(c))
        ) {
          insideManagedController = true;
          break;
        }
        p = anc.parent;
      }
      if (controlsId) {
        const isDynamicControls = controlsId === '{dynamic}' || controlsId.startsWith('{');
        const targetExists = isDynamicControls || nodes.some(n => n.attrs.id === controlsId);
        if (!targetExists) {
          report(
            'a11y-aria-controls-binding',
            'warning',
            `Trigger declares aria-controls="${controlsId}", but no element with id="${controlsId}" exists in the composition.`,
            node.line,
            `Add id="${controlsId}" to the controlled panel or menu element.`,
          );
        }
      } else if (!insideManagedController) {
        report(
          'a11y-aria-controls-binding',
          'warning',
          'Interactive trigger with aria-expanded is missing an aria-controls="<panel-id>" binding.',
          node.line,
          'Add aria-controls="<target-id>" on the trigger and matching id="<target-id>" on the controlled region.',
        );
      }
    }

    // --- Modal Dialog Keyboard Focus Trap Heuristic ---
    const isModalDialog =
      node.attrs.role === 'dialog' ||
      node.attrs.role === 'alertdialog' ||
      classes.includes('dialog') ||
      classes.includes('alert-dialog');
    if (isModalDialog) {
      const descendants = nodes.filter(candidate => {
        if (candidate === node) return false;
        let ptr = candidate.parent;
        while (ptr !== null) {
          if (nodes[ptr] === node) return true;
          ptr = nodes[ptr]!.parent;
        }
        return false;
      });
      const hasFocusableControl = descendants.some(
        d =>
          ['button', 'input', 'select', 'textarea', 'a'].includes(d.tag) ||
          d.attrs.tabindex !== undefined ||
          d.attrs.autofocus !== undefined,
      );
      if (node.tag !== 'dialog' && node.attrs['aria-modal'] !== 'true') {
        report(
          'a11y-dialog-focus-trap',
          'warning',
          'Non-native dialog container is missing aria-modal="true" for keyboard focus trapping.',
          node.line,
          'Use native <dialog class="dialog"> or add role="dialog" aria-modal="true" with a focusable close button.',
        );
      } else if (descendants.length > 0 && !hasFocusableControl) {
        report(
          'a11y-dialog-focus-trap',
          'warning',
          'Dialog container has no focusable control (<button>, <input>, or [tabindex]) for keyboard focus trapping and dismissal.',
          node.line,
          'Include at least one focusable action or close <button type="button" class="btn"> inside the dialog.',
        );
      }
    }
  }
  if (options.checkLegacySyntax || options.enforceFsm) {
    const elementNodes = nodes.filter(n => !['script', 'style'].includes(n.tag));
    const divCount = elementNodes.filter(n => n.tag === 'div').length;
    const hasSemanticTag = elementNodes.some(n => SEMANTIC_TAGS.has(n.tag));
    if ((!isScriptModule || elementNodes.some(n => n.tag === 'html' || n.tag === 'body')) && (elementNodes.some(n => n.tag === 'html' || n.tag === 'body') || elementNodes.length >= 10) && divCount >= 6 && !hasSemanticTag) {
      report(
        'semantic-div-nesting',
        'warning',
        'Generic <div> nesting detected without semantic HTML5 landmarks.',
        elementNodes[0]?.line ?? 1,
        'Replace outer layout <div> wrappers with <main>, <header>, <nav>, <section>, or <aside>.',
      );
    }
  }
  const mains = nodes.filter(node => node.tag === 'main');
  const primaryHeadings = nodes.filter(node => node.tag === 'h1');
  if (!isScriptModule && mains.length > 1) {
    report('duplicate-main-landmark', 'error', `Found ${mains.length} main landmarks; exactly one is allowed.`, mains[1]!.line, 'Keep one main element and convert the others to sections.');
  }
  if (!isScriptModule && primaryHeadings.length > 1) {
    report('duplicate-primary-heading', 'error', `Found ${primaryHeadings.length} h1 elements; exactly one is allowed.`, primaryHeadings[1]!.line, 'Keep one h1 and demote later headings to h2.');
  }
  const pageLandmarks = nodes.filter(node => node.parent === null);
  const header = pageLandmarks.find(node => node.tag === 'header');
  const main = pageLandmarks.find(node => node.tag === 'main');
  const footer = pageLandmarks.find(node => node.tag === 'footer');
  if (!isScriptModule && header && main && header.index > main.index) {
    report('structural-order', 'error', 'Header appears after main in source order.', header.line, 'Move header before main.');
  }
  if (!isScriptModule && footer && main && footer.index < main.index) {
    report('structural-order', 'error', 'Footer appears before main in source order.', footer.line, 'Move footer after main.');
  }
  const anchors = new Map<string, HtmlNode>();
  for (const node of nodes) {
    const anchor = node.attrs['data-macro-anchor'];
    if (anchor === undefined || anchor === '{dynamic}') continue;
    if (!SAFE_ANCHOR.test(anchor)) {
      report('macro-anchor-invalid', 'error', `Invalid macro anchor '${anchor}'.`, node.line, 'Use a lowercase ASCII ID such as data-macro-anchor="content-main".');
    } else if (anchors.has(anchor)) {
      report('macro-anchor-duplicate', 'error', `Duplicate macro anchor '${anchor}'.`, node.line, 'Give every macro anchor a unique ID.');
    } else {
      anchors.set(anchor, node);
    }
  }
  const semanticsRegistry = defaultSemanticsStore.getRegistry();
  for (const node of nodes) {
    const recipeId = node.attrs['data-fsm-recipe'];
    const stateId = node.attrs['data-fsm-state'];
    if (stateId !== undefined && recipeId === undefined) {
      report('fsm-binding-missing', 'error', 'data-fsm-state requires data-fsm-recipe on the same element.', node.line, 'Bind both the recipe and one of its declared states.');
      continue;
    }
    if (recipeId === undefined || recipeId === '{dynamic}') continue;
    const recipeRef = semanticsRegistry.aliases[recipeId];
    const recipe = recipeRef ? semanticsRegistry.fsmRecipes[recipeRef] : undefined;
    if (!recipe) {
      report('fsm-recipe-invalid', 'error', `Unknown FSM recipe '${recipeId}'.`, node.line, 'Use a recipe ID returned by get_fsm_recipe.');
    } else if (stateId === undefined) {
      report('fsm-state-missing', 'error', `FSM recipe '${recipeId}' has no bound data-fsm-state.`, node.line, `Set data-fsm-state="${recipe.initialStates[0]}".`);
    } else if (stateId !== '{dynamic}' && !recipe.states.some(state => state.id === stateId)) {
      report('fsm-state-invalid', 'error', `State '${stateId}' is not declared by FSM recipe '${recipeId}'.`, node.line, `Use one of: ${recipe.states.map(state => state.id).sort().join(', ')}.`);
    }
  }
  for (const [parent, buttons] of primaryByParent) {
    if (isScriptModule && parent === null) continue;
    if (buttons.length > 1) report('primary-hierarchy', 'warning', `This ${parent === null ? 'root' : nodes[parent]!.tag} action group has ${buttons.length} primary buttons. Keep one primary; use secondary or ghost for alternatives.`, buttons[1]!.line);
  }
  const textNodes = nodes.filter(node => /^(?:h[1-6]|p|li|label|th|td)$/.test(node.tag));
  const centered = (node: HtmlNode) => {
    let current: HtmlNode | undefined = node;
    while (current) {
      if (current.classes.includes('text-left') || current.classes.includes('text-start')) return false;
      if (current.classes.includes('text-center')) return true;
      current = current.parent === null ? undefined : nodes[current.parent];
    }
    return false;
  };
  if (!isScriptModule && textNodes.length >= 2 && textNodes.every(centered)) report('everything-centered', 'warning', 'All detected content is centered. Use left aligned body text and reserve centering for a small focal element.', textNodes[0]!.line);
  if (!isScriptModule) {
    for (const [component, line] of required) {
      if (!bundle && !hasImport(component)) {
        const message = isAstro
          ? `Import "basecoat-css/${component}" in a processed Astro script, or omit this warning if a parent layout already loads it.`
          : `Load "basecoat-css/${component}" (via bundled module or local <script src>) after "basecoat-css/basecoat"; omit if a parent layout or custom controller already supplies it.`;
        report('missing-js-module', 'warning', message, line);
      }
    }
    if (required.size && !bundle && !hasImport('basecoat')) report('missing-js-runtime', 'warning', 'Load "basecoat-css/basecoat" before selective component modules; a parent layout may already supply it.', [...required.values()][0]!);
    if (required.size && !bundle && hasImport('basecoat')) {
      const runtime = importOrder.findIndex(value => importedModule(value) === 'basecoat');
      const module = importOrder.findIndex(value => required.has(importedModule(value) ?? ''));
      if (module >= 0 && runtime > module) report('js-import-order', 'warning', 'Load the Basecoat runtime before component modules so window.basecoat exists when modules register.', [...required.values()][0]!);
    }
  }
  if (droppedErrors > 0) {
    const notice: CompositionIssue = {
      rule: 'issues-truncated',
      severity: 'error',
      message: `${droppedErrors} additional error(s) omitted; fix listed issues and re-validate.`,
      line: 1,
    };
    if (issues.length >= ISSUE_CAP) {
      let slot = ISSUE_CAP - 1;
      for (let i = ISSUE_CAP - 1; i >= 0; i--) {
        if (issues[i]!.severity === 'warning') { slot = i; break; }
      }
      issues[slot] = notice;
    } else {
      issues.push(notice);
    }
  }
  return {
    valid: !hasErrors,
    issues,
    truncated,
    errorsOmitted: droppedErrors > 0,
    limitations: LIMITATIONS,
  };
}
