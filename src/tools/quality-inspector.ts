// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import { z } from 'zod';
import { assertDetailBudget, MAX_DETAIL_BYTES, responseBytes } from './budget.js';
import {
  discoverProjectClassBranches,
  prepareInspectionCode,
  validateComposition,
  VALIDATE_COMPOSITION_MAX_BYTES,
  type CompositionIssue,
  type ValidationOptions,
} from './validate.js';

import { parseHtmlWithDiagnostics } from './html.js';

export const QUALITY_INSPECTOR_MAX_BYTES = 524_288;

export const qualityInspectorInputShape = {
  code: z
    .string()
    .max(QUALITY_INSPECTOR_MAX_BYTES)
    .optional()
    .describe('HTML/component markup string to inspect for syntax violations, a11y omissions, and quality metrics.'),
  html: z
    .string()
    .max(QUALITY_INSPECTOR_MAX_BYTES)
    .optional()
    .describe('Alternative parameter alias for the code string to inspect.'),
  markup: z
    .string()
    .max(QUALITY_INSPECTOR_MAX_BYTES)
    .optional()
    .describe('Alternative parameter alias for the markup snippet to inspect.'),
  semanticProfile: z
    .string()
    .max(64)
    .optional()
    .describe('Semantic token rhythm profile to validate against; omit to skip semantic token checks.'),
  densityProfile: z
    .enum(['comfortable', 'compact'])
    .optional()
    .describe('Density profile context: "comfortable" (standard rhythm) or "compact" (dense micro-spacing allowed).'),
  enforceFsm: z
    .boolean()
    .optional()
    .describe('Whether to strictly enforce FSM data-state bindings and field-group hierarchies on interactive controls.'),
  id: z.string().optional().describe('Accepted, unused.'),
  componentId: z.string().optional().describe('Accepted, unused.'),
  name: z.string().optional().describe('Accepted, unused.'),
  environment: z
    .enum(['html', 'astro', 'js', 'ts', 'react', 'vue', 'svelte'])
    .optional()
    .describe('Target environment for inspection (auto-inferred for .astro/.js/.ts paths; defaults to html).'),
  stylePack: z
    .enum(['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'])
    .optional()
    .describe('Basecoat style pack context (mira and lyra default densityProfile to compact).'),
  filePath: z
    .string()
    .max(512)
    .optional()
    .describe('Relative project file path (HTML, Astro, JS, or TS) to inspect directly from disk without copying markup.'),
  filePaths: z
    .array(z.string().max(512))
    .min(1)
    .max(1000)
    .optional()
    .describe('Batch of relative or workspace file paths (HTML/Astro/JS/TS) to inspect in one call.'),
  files: z
    .array(
      z.strictObject({
        filePath: z.string().min(1).max(512),
        code: z.string().max(QUALITY_INSPECTOR_MAX_BYTES),
        environment: z.enum(['html', 'astro', 'js', 'ts', 'react', 'vue', 'svelte']).optional(),
      }),
    )
    .min(1)
    .max(1000)
    .optional()
    .describe('Batch of pre-read files ({ filePath, code, environment? }) audited against projectRoot CSS/DOM hooks in one call.'),
  snippets: z
    .array(
      z.union([
        z.string().max(QUALITY_INSPECTOR_MAX_BYTES),
        z.strictObject({
          id: z.string().min(1).max(200).optional(),
          label: z.string().min(1).max(200).optional(),
          code: z.string().max(QUALITY_INSPECTOR_MAX_BYTES),
          environment: z.enum(['html', 'astro', 'js', 'ts', 'react', 'vue', 'svelte']).optional(),
        }),
      ]),
    )
    .min(1)
    .max(200)
    .optional()
    .describe('Batch of inline HTML/Astro/JS/TS snippets (strings or { id?, label?, code, environment? }) audited against projectRoot in one call.'),
  projectRoot: z
    .string()
    .max(512)
    .optional()
    .describe('Optional project/workspace root directory for resolving relative filePath(s) and discovering project CSS/DOM hook classes.'),
  allowClasses: z
    .array(z.string().max(80))
    .max(64)
    .optional()
    .describe('Additional custom project CSS classes to allow alongside Basecoat component namespaces.'),
  scope: z
    .enum(['document', 'main'])
    .optional()
    .describe('Inspection scope: "document" (full file, default) or "main" (isolate <main>...</main> preserving original 1-based line numbers for rendered CMS/SSR pages).'),
  cms: z
    .boolean()
    .optional()
    .describe('Rendered CMS/SSR live-page mode (WordPress/Drupal/Shopify): ignores CMS core inline resets, host runtime scripts, and third-party plugin embeds (.gform_wrapper, .wpcf7, #wpadminbar) while auditing Basecoat markup.'),
  allowedOrigins: z
    .array(z.string().max(200))
    .max(16)
    .optional()
    .describe('Self-hosted site origins (e.g. ["scheme://www.example.com"]) treated as local assets rather than external CDN dependencies (canonical/og:url origin is auto-detected).'),
};

export type QualityInspectorInput = z.infer<z.ZodObject<typeof qualityInspectorInputShape>>;

const A11Y_RULE_PREFIX = /^(?:a11y-|color-contrast-wcag|duplicate-main-landmark|duplicate-primary-heading|structural-order|fsm-|semantic-div-nesting|field-group|dual-invalid|dialog-accessible)/;

function defaultRepairForIssue(issue: CompositionIssue): string {
  if (issue.repair) return issue.repair;
  switch (issue.rule) {
    case 'no-space-xy':
      return 'Replace space-x/space-y with flex gap-* or flex flex-col gap-*.';
    case 'icon-data-attribute-no-size':
      return 'Remove manual size-4 / w-4 h-4 from [data-icon] element; Basecoat styles icon dimensions automatically.';
    case 'field-group-hierarchy':
      return 'Wrap input and label in <div class="field" data-component="field">.';
    case 'dual-invalid-contract':
      return 'Add aria-invalid="true" to input control matching container data-invalid="true".';
    case 'dialog-accessible-title':
      return 'Add <h2> title with aria-labelledby on <dialog>.';
    case 'empty-and-skeleton-primitives':
      return 'Use .skeleton or .empty primitives instead of custom divs.';
    case 'emoji-usage':
      return 'Replace Unicode emojis with inline Lucide/Phosphor SVG (<svg class="size-4" ...>).';
    case 'cdn-dependency':
      return 'Remove external CDN <script>/<link> and bundle local Basecoat/Tailwind assets.';
    case 'invalid-basecoat-class':
      return 'Use canonical Basecoat classes (.btn, .card, .input, .field, .tabs, .dialog) and data-variant/data-size.';
    case 'legacy-compat-class':
      return 'Migrate legacy class to modern Basecoat 1.5.2 .btn/.badge/.alert with data-variant/data-size.';
    case 'surface-double-framing':
      return 'Remove redundant outer border/ring framing or .card inside overlay surfaces.';
    case 'unlayered-css-reset':
      return 'Wrap element CSS resets inside @layer base { ... }.';
    case 'arbitrary-dimension':
      return 'Replace arbitrary bracket dimensions (e.g. w-[327px]) with 4px/8px Tailwind scale utilities (e.g. w-80, max-w-md, h-12).';
    case 'color-contrast-wcag':
      return 'Pair semantic surface tokens with their high-contrast foreground counterparts (e.g. bg-primary + text-primary-foreground).';
    case 'a11y-aria-controls-binding':
      return 'Bind aria-controls="<target-id>" on aria-expanded triggers to a matching id="<target-id>" on the panel.';
    case 'a11y-dialog-focus-trap':
      return 'Use native <dialog class="dialog"> or role="dialog" aria-modal="true" and include a focusable close <button>.';
    case 'spacing-rhythm':
      return 'Snap spacing to approved scale steps: 0, 2, 4, 6, 8, 12 (or compact micro-steps).';
    case 'all-js-bundle':
      return 'Import "basecoat-css/basecoat" plus only the granular component scripts used on the page.';
    case 'a11y-img-alt':
      return 'Add alt="..." (or alt="" for decorative images) to <img>.';
    case 'a11y-button-icon-label':
      return 'Add aria-label="..." to icon-only <button> elements.';
    case 'a11y-landmark-label':
      return 'Add aria-label="..." to distinguish <nav> and <aside> landmarks.';
    case 'a11y-input-label':
      return 'Wrap control in <div class="field"><label class="label" for="id">...</label><input id="id" ...></div>.';
    case 'table-overflow-wrapper':
      return 'Wrap <table> in <div class="overflow-x-auto"> to prevent mobile overflow.';
    case 'kpi-metric-tabular-nums':
      return 'Add class "tabular-nums" to large KPI metric values.';
    case 'table-numeric-alignment':
      return 'Add class "text-right" (or "text-end") to numeric table cells.';
    case 'a11y-focus-ring':
      return 'Add "focus-visible:ring-2 focus-visible:ring-ring" or remove outline-none.';
    case 'duplicate-style-pack-import':
      return 'Keep only one @import "basecoat-css/<pack>"; instead of combining multiple packs.';
    case 'monolithic-basecoat-css':
      return 'Call basecoat_setup_config with components=[...] for granular CSS imports.';
    case 'secondary-card-surface-collision':
      return 'Give --secondary a distinct surface value from --card so secondary badges remain visible.';
    case 'card-max-w-prose':
      return 'Move max-w-prose to an inner prose div instead of placing it directly on .card.';
    case 'fieldset-items-center':
      return 'Remove items-center from .fieldset, or add flex-row for an inline control bar.';
    case 'inline-control-height-mismatch':
      return 'Match inline button height utility (e.g. h-9 for 36px form bars; Mira data-size="lg" is 32px/h-8) to sibling input/select.';
    case 'grid-child-min-w-0':
      return 'Add min-w-0 to grid item <li> wrapping truncated flex content to avoid mobile overflow.';
    case 'hidden-display-conflict':
      return 'Add explicit flex or grid alongside hidden (e.g. class="hidden flex flex-col") so toggling hidden restores layout.';
    case 'a11y-select-onchange-submit':
      return 'Remove onchange submit navigation from <select> and pair it with an explicit visible <button class="btn h-9">.';
    case 'a11y-empty-stretched-link':
      return 'Put the title text directly inside <a class="after:absolute after:inset-0 rounded-sm focus-ring">Title</a>.';
    case 'a11y-touch-target-wrap-overlap':
      return 'Size wrapped .touch-target-44 chips to 32px (h-8 or Mira data-size="lg") or raise row gap to gap-y-2.5.';
    case 'a11y-listbox-missing-options':
      return 'Add role="option" to items or replace role="listbox" with role="status" / standard buttons.';
    case 'a11y-label-title-only-hint':
      return 'Move <label title="..."> requirements into visible hint text referenced via aria-describedby.';
    case 'select-webkit-appearance':
      return 'Add -webkit-appearance: none; alongside appearance: none; on custom select styles.';
    case 'field-role-group-direction':
      return 'Add flex-row (or flex-col) explicitly to .field > [role="group"] when using flex-wrap.';
    case 'a11y-nested-interactive':
      return 'Unnest interactive <a>/<button> elements and place secondary links as siblings above stretched overlay links.';
    case 'missing-js-module':
      return 'Load the granular Basecoat JS controller module (or use native <details name> / custom --slider-value JS).';
    case 'missing-js-runtime':
      return 'Load "basecoat-css/basecoat" before granular Basecoat component scripts.';
    case 'btn-icon-data-attribute':
      return 'Add data-icon="inline-start" (leading) or data-icon="inline-end" (trailing) to <svg> inside .btn so Basecoat balances inline padding.';
    case 'premature-css-invalid':
      return "Replace ':invalid' with ':user-invalid' (Tailwind v4 'user-invalid:*') or Basecoat '[aria-invalid=\"true\"]'.";
    case 'ime-unsafe-enter-submit':
      return 'Guard Enter keydown handlers with if (event.key === "Enter" && !event.isComposing && !event.shiftKey).';
    case 'a11y-nested-form':
      return 'Unnest <form> elements or associate external controls via form="<form-id>".';
    case 'a11y-heading-in-summary':
      return 'Style <summary> text directly with font-medium and place a group heading (<h2>) above the <details>/accordion.';
    case 'a11y-redundant-dialog-aria':
      return 'Remove role="dialog" and aria-modal from native <dialog> (add closedby="any" for zero-JS light-dismiss if desired).';
    default:
      return issue.message;
  }
}

export function runQualityInspector(
  code: string,
  options: ValidationOptions & { enforceFsm?: boolean } = {},
) {
  const prepared = prepareInspectionCode(code, options);
  const base = validateComposition(prepared.code, {
    ...options,
    checkLegacySyntax: true,
    maxBytes: options.maxBytes ?? QUALITY_INSPECTOR_MAX_BYTES,
    _preparedOrigins: prepared.origins,
    _preparedAssetCode: prepared.assetCode,
    _skipPrepare: true,
  });
  const allIssues: CompositionIssue[] = [...base.issues];

  const parsed = parseHtmlWithDiagnostics(prepared.code, discoverProjectClassBranches(options.projectRoot), {
    scriptModule: options.environment === 'js' || options.environment === 'ts',
  });
  const seenRulesOnNodes = new Set<string>();

  for (let idx = 0; idx < parsed.nodes.length; idx++) {
    const node = parsed.nodes[idx]!;
    const nodeBranchClasses = node.classBranches ? node.classBranches.flat() : node.classes;

    // 1. space-x-* / space-y-* classes -> violation with auto-fix suggestion
    for (const cls of nodeBranchClasses) {
      if (/(?:^|:)space-[xy]-/.test(cls)) {
        const key = `no-space-xy:${node.line}`;
        if (!seenRulesOnNodes.has(key)) {
          seenRulesOnNodes.add(key);
          const isY = cls.includes('space-y-');
          allIssues.push({
            line: node.line,
            column: node.column,
            rule: 'no-space-xy',
            severity: 'warning',
            message: `Class '${cls}' violates no-space-xy; use flex gap-* or flex flex-col gap-*.`,
            repair: isY ? 'Replace space-y-* with flex flex-col gap-*.' : 'Replace space-x-* with flex items-center gap-*.',
          });
        }
      }
    }

    // 2. data-icon element having size-4 or w-4 h-4 -> violation
    if (node.attrs['data-icon'] !== undefined) {
      const hasSize4 = node.classes.includes('size-4');
      const hasW4H4 = node.classes.includes('w-4') && node.classes.includes('h-4');
      if (hasSize4 || hasW4H4) {
        const key = `icon-data-attribute-no-size:${node.line}`;
        if (!seenRulesOnNodes.has(key)) {
          seenRulesOnNodes.add(key);
          allIssues.push({
            line: node.line,
            column: node.column,
            rule: 'icon-data-attribute-no-size',
            severity: 'warning',
            message: 'Element with [data-icon] has manual sizing classes; Basecoat handles data-icon dimensions.',
            repair: 'Remove manual size-4 / w-4 h-4 on [data-icon].',
          });
        }
      }
    }

    // 2B. Labeled .btn with inline <svg> missing data-icon="inline-start|inline-end"
    if ((node.tag === 'button' || node.tag === 'a') && node.classes.includes('btn')) {
      const dataSize = node.attrs['data-size'] ?? '';
      const isIconSized =
        dataSize.startsWith('icon') ||
        node.classes.some(c => /^size-\d+$/.test(c)) ||
        (node.classes.some(c => /^w-\d+$/.test(c)) && node.classes.some(c => /^h-\d+$/.test(c)));
      if (!isIconSized) {
        const svgs: typeof parsed.nodes = [];
        let hasVisibleLabel = (node.textContent ?? '').replace(/<\?[\s\S]*?\?>/g, '').trim().length > 0;
        for (let j = idx + 1; j < parsed.nodes.length; j++) {
          const cand = parsed.nodes[j]!;
          let ptr = cand.parent;
          let isDescendant = false;
          let insideSvgOrSrOnly = false;
          while (ptr !== null) {
            if (ptr === idx) {
              isDescendant = true;
              break;
            }
            const anc = parsed.nodes[ptr]!;
            if (anc.tag === 'svg' || anc.classes.includes('sr-only')) {
              insideSvgOrSrOnly = true;
            }
            ptr = anc.parent;
          }
          if (!isDescendant || insideSvgOrSrOnly) continue;
          if (cand.tag === 'svg') {
            if (!cand.classes.includes('animate-spin') && !cand.classes.includes('sr-only')) {
              svgs.push(cand);
            }
            continue;
          }
          if (!cand.classes.includes('sr-only')) {
            const txt = (cand.textContent ?? '').replace(/<\?[\s\S]*?\?>/g, '').trim();
            if (txt.length > 0) hasVisibleLabel = true;
          }
        }
        if (hasVisibleLabel && svgs.length > 0 && svgs.every(s => s.attrs['data-icon'] === undefined)) {
          const targetSvg = svgs[0]!;
          const key = `btn-icon-data-attribute:${targetSvg.line}`;
          if (!seenRulesOnNodes.has(key)) {
            seenRulesOnNodes.add(key);
            allIssues.push({
              line: targetSvg.line,
              column: targetSvg.column,
              rule: 'btn-icon-data-attribute',
              severity: 'warning',
              message: 'Inline <svg> inside labeled .btn is missing data-icon="inline-start|inline-end", causing asymmetric optical padding.',
              repair: 'Add data-icon="inline-start" (leading) or data-icon="inline-end" (trailing) on <svg> inside .btn.',
            });
          }
        }
      }
    }

    // 3A. Raw <input> stacked with <label> inside a space-y-* div without data-component="field" / .field when enforceFsm is enabled
    if (options.enforceFsm && node.tag === 'div' && node.classes.some(c => /(?:^|:)space-y-/.test(c))) {
      const isField = node.classes.includes('field') || node.attrs['data-component'] === 'field';
      if (!isField) {
        const children = parsed.nodes.filter(n => n.parent === idx);
        const hasInput = children.some(c => c.tag === 'input' && c.attrs.type !== 'hidden');
        const hasLabel = children.some(c => c.tag === 'label');
        if (hasInput && hasLabel) {
          const key = `field-group-hierarchy:${node.line}`;
          if (!seenRulesOnNodes.has(key)) {
            seenRulesOnNodes.add(key);
            allIssues.push({
              line: node.line,
              column: node.column,
              rule: 'field-group-hierarchy',
              severity: 'error',
              message: 'Raw input stacked with label in space-y div without data-component="field" or .field wrapper.',
              repair: 'Wrap with <div class="field" data-component="field">.',
            });
          }
        }
      }
    }

    // 3B. Missing aria-invalid when data-invalid is used
    if (node.attrs['data-invalid'] !== undefined && node.attrs['data-invalid'] !== 'false') {
      // If node is an input/textarea/select itself
      if (['input', 'textarea', 'select'].includes(node.tag)) {
        if (!node.attrs['aria-invalid'] || node.attrs['aria-invalid'] === 'false') {
          const key = `dual-invalid-contract:${node.line}`;
          if (!seenRulesOnNodes.has(key)) {
            seenRulesOnNodes.add(key);
            allIssues.push({
              line: node.line,
              column: node.column,
              rule: 'dual-invalid-contract',
              severity: 'error',
              message: 'Control marked data-invalid is missing aria-invalid="true".',
              repair: 'Add aria-invalid="true" matching data-invalid="true".',
            });
          }
        }
      } else {
        // Container with data-invalid
        const descendantInputs = parsed.nodes.filter(
          n => ['input', 'textarea', 'select'].includes(n.tag) && n.line >= node.line,
        );
        for (const inputNode of descendantInputs) {
          // Check if parent chain links to this container
          let p: number | null = inputNode.parent;
          let isDescendant = false;
          while (p !== null) {
            if (p === idx) {
              isDescendant = true;
              break;
            }
            p = parsed.nodes[p]?.parent ?? null;
          }
          if (isDescendant && (!inputNode.attrs['aria-invalid'] || inputNode.attrs['aria-invalid'] === 'false')) {
            const key = `dual-invalid-contract:${inputNode.line}`;
            if (!seenRulesOnNodes.has(key)) {
              seenRulesOnNodes.add(key);
              allIssues.push({
                line: inputNode.line,
                column: inputNode.column,
                rule: 'dual-invalid-contract',
                severity: 'error',
                message: 'Input inside data-invalid container is missing aria-invalid="true".',
                repair: 'Add aria-invalid="true" matching container data-invalid="true".',
              });
            }
          }
        }
      }
    }
  }
  const reportableIssues = allIssues.filter(i => i.rule !== 'dynamic-attributes');
  const errors = reportableIssues.filter(i => i.severity === 'error').length;
  const warnings = reportableIssues.filter(i => i.severity === 'warning').length;
  const info =
    reportableIssues.filter(i => i.severity === 'info').length +
    (allIssues.some(i => i.rule === 'dynamic-attributes') ? 1 : 0);

  const rawScore = 100 - errors * 15 - warnings * 5;
  const score = Math.max(0, Math.min(100, rawScore));
  const grade: 'A' | 'B' | 'C' | 'D' | 'F' =
    score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
  const valid = base.valid && errors === 0;

  type GroupedViolation = {
    line: number;
    severity: 'error' | 'warning';
    rule: string;
    message: string;
    count: number;
    lines: number[];
  };

  const groupByRule = (predicate: (rule: string) => boolean): GroupedViolation[] => {
    const byRule = new Map<string, GroupedViolation>();
    for (const i of reportableIssues) {
      if (i.severity === 'info' || !predicate(i.rule)) continue;
      const existing = byRule.get(i.rule);
      if (existing) {
        existing.count += 1;
        if (!existing.lines.includes(i.line) && existing.lines.length < 6) {
          existing.lines.push(i.line);
        }
      } else {
        byRule.set(i.rule, {
          line: i.line,
          severity: i.severity,
          rule: i.rule,
          message: i.message,
          count: 1,
          lines: [i.line],
        });
      }
    }
    return [...byRule.values()];
  };

  const syntaxViolationsRaw = groupByRule(rule => !A11Y_RULE_PREFIX.test(rule));
  const accessibilityOmissionsRaw = groupByRule(rule => A11Y_RULE_PREFIX.test(rule));

  const seenFixes = new Set<string>();
  const autoFixSuggestionsRaw: Array<{ line: number; rule: string; fix: string }> = [];
  for (const i of reportableIssues) {
    if (i.severity === 'info' || seenFixes.has(i.rule)) continue;
    seenFixes.add(i.rule);
    autoFixSuggestionsRaw.push({
      line: i.line,
      rule: i.rule,
      fix: defaultRepairForIssue(i),
    });
  }

  const formatGrouped = (rows: GroupedViolation[], maxMsgLen: number, includeLines: boolean) =>
    rows.map(v => ({
      line: v.line,
      severity: v.severity,
      rule: v.rule,
      message: v.message.slice(0, maxMsgLen),
      ...(v.count > 1 ? { count: v.count } : {}),
      ...(includeLines && v.count > 1 && v.lines.length > 1 ? { lines: v.lines } : {}),
    }));

  // Preserve violation rows first; drop optional autoFixes alias and line arrays before dropping rules.
  for (const cap of [10, 8, 6, 5, 4, 3, 2, 1, 0]) {
    for (const includeAutoFixesAlias of [true, false]) {
      for (const includeLines of [true, false]) {
        for (const msgLen of [120, 80, 45]) {
          const fixCap = Math.min(cap, msgLen >= 100 ? 3 : 1);
          const syntaxViolations = formatGrouped(
            syntaxViolationsRaw.slice(0, cap),
            msgLen === 45 ? 50 : msgLen,
            includeLines,
          );
          const accessibilityOmissions = formatGrouped(
            accessibilityOmissionsRaw.slice(0, cap),
            msgLen,
            includeLines,
          );
          const autoFixSuggestions = autoFixSuggestionsRaw.slice(0, fixCap).map(v => ({
            ...v,
            fix: v.fix.slice(0, msgLen),
          }));
          const candidate = {
            stage: '4-quality-inspector',
            score,
            grade,
            valid,
            passed: valid,
            summary: {
              errors,
              warnings,
              info,
              truncated:
                base.truncated ||
                syntaxViolationsRaw.length > cap ||
                accessibilityOmissionsRaw.length > cap ||
                autoFixSuggestionsRaw.length > fixCap,
            },
            syntaxViolations,
            ariaOmissions: accessibilityOmissions,
            accessibilityOmissions,
            autoFixSuggestions,
            ...(includeAutoFixesAlias ? { autoFixes: autoFixSuggestions } : {}),
          };
          if (responseBytes(candidate) <= MAX_DETAIL_BYTES) {
            return candidate;
          }
        }
      }
    }
  }

  const minimal = {
    stage: '4-quality-inspector',
    score,
    grade,
    valid,
    passed: valid,
    summary: { errors, warnings, info, truncated: true },
    syntaxViolations: [],
    ariaOmissions: [],
    accessibilityOmissions: [],
    autoFixSuggestions: [],
  };
  assertDetailBudget(minimal);
  return minimal;
}

export interface BatchInspectItem {
  filePath: string;
  code: string;
  projectRoot?: string;
  environment?: 'html' | 'astro' | 'js' | 'ts' | 'react' | 'vue' | 'svelte';
}

export function runQualityInspectorBatch(
  items: BatchInspectItem[],
  options: Omit<ValidationOptions, 'projectRoot' | 'environment'> & {
    enforceFsm?: boolean;
    includeResults?: boolean;
  } = {},
) {
  const grades: Record<'A' | 'B' | 'C' | 'D' | 'F', number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  let passedCount = 0;
  let failedCount = 0;
  let perfectCount = 0;
  let cleanCount = 0;
  let scoreSum = 0;

  const problemFiles: Array<{
    filePath: string;
    score: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    errors: number;
    warnings: number;
    issues: Array<{ line: number; severity: 'error' | 'warning'; rule: string; message: string }>;
  }> = [];
  const results: Array<{
    id: string;
    score: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    valid: boolean;
    errors: number;
    warnings: number;
    rules: string[];
  }> = [];

  for (const item of items) {
    const res = runQualityInspector(item.code, {
      ...options,
      projectRoot: item.projectRoot,
      environment: item.environment,
    });
    grades[res.grade] += 1;
    scoreSum += res.score;
    if (res.valid) passedCount += 1;
    else failedCount += 1;
    if (options.includeResults) {
      const ruleSet = new Set<string>();
      for (const issue of res.syntaxViolations) ruleSet.add(issue.rule);
      for (const issue of res.accessibilityOmissions) ruleSet.add(issue.rule);
      results.push({
        id: item.filePath,
        score: res.score,
        grade: res.grade,
        valid: res.valid,
        errors: res.summary.errors,
        warnings: res.summary.warnings,
        rules: [...ruleSet],
      });
    }
    if (res.summary.errors === 0 && res.summary.warnings === 0) {
      cleanCount += 1;
      if (res.score === 100) perfectCount += 1;
    } else {
      const compactIssues = [...res.syntaxViolations, ...res.accessibilityOmissions]
        .slice(0, 6)
        .map(v => ({
          line: v.line,
          severity: v.severity,
          rule: v.rule,
          message: v.message.slice(0, 120),
        }));
      problemFiles.push({
        filePath: item.filePath,
        score: res.score,
        grade: res.grade,
        errors: res.summary.errors,
        warnings: res.summary.warnings,
        issues: compactIssues,
      });
    }
  }

  // Worst first: the byte compactor keeps only the head of the list.
  problemFiles.sort((a, b) => b.errors - a.errors || a.score - b.score);

  return {
    stage: '4-quality-inspector' as const,
    batch: true as const,
    total: items.length,
    passedCount,
    failedCount,
    perfectCount,
    cleanCount,
    averageScore: items.length > 0 ? Number((scoreSum / items.length).toFixed(1)) : 100,
    grades,
    ...(options.includeResults ? { results } : {}),
    problemFiles,
  };
}
