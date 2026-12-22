// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { byteLength, DEFAULT_STAGE_MAX_BYTES } from './budget.js';

export interface ComponentStackItem {
  id: string;
  category: string;
  name: string;
  description: string;
  slotTarget?: string;
  components: string[];
  fsmContracts: string[];
  dependencies: { js: string[]; css?: string[] };
  html: string;
}

export interface ComponentStacksCatalog {
  schemaVersion: number;
  totalStacks: number;
  categories: string[];
  stacks: ComponentStackItem[];
}

function loadStacksCatalog(): ComponentStacksCatalog {
  const urlPath = fileURLToPath(new URL('../data/catalog/component-stacks.json', import.meta.url));
  if (existsSync(urlPath)) {
    return JSON.parse(readFileSync(urlPath, 'utf-8'));
  }
  const altPath = urlPath.includes('/dist/')
    ? urlPath.replace('/dist/', '/src/')
    : urlPath.replace('/src/', '/dist/');
  if (existsSync(altPath)) {
    return JSON.parse(readFileSync(altPath, 'utf-8'));
  }
  return JSON.parse(readFileSync(urlPath, 'utf-8'));
}

export const stacksCatalog: ComponentStacksCatalog = loadStacksCatalog();

export const composeStackInputShape = {
  shellId: z
    .string()
    .max(80)
    .optional()
    .describe(
      'Shell architecture ID from shell-stacks: sidebar-01..sidebar-16, topbar-shell, inset-shell, split-shell, saas-multi-tenant-shell, ai-agent-studio-shell, saas-settings-billing-shell, saas-inbox-triage-shell, editorial-portal-shell. Defaults to sidebar-01.',
    ),
  id: z
    .string()
    .max(80)
    .optional()
    .describe('Poka-Yoke alias for shellId.'),
  componentId: z
    .string()
    .max(80)
    .optional()
    .describe('Poka-Yoke alias for shellId.'),
  name: z
    .string()
    .max(80)
    .optional()
    .describe('Poka-Yoke alias for shellId.'),
  shell: z
    .string()
    .max(80)
    .optional()
    .describe('Poka-Yoke alias for shellId.'),
  headerId: z
    .string()
    .max(80)
    .optional()
    .describe(
      'Optional header stack ID from header-stacks: breadcrumb-command-header, tabs-filter-header, or date-range-export-header.',
    ),
  stack: z
    .string()
    .max(80)
    .optional()
    .describe(
      'Single stack or shell ID alias (if a shell-stacks ID such as "editorial-portal-shell" is passed, selects shellId; otherwise hydrates stacks: [stack]).',
    ),
  stacks: z
    .union([
      z.array(z.string().max(80)).max(12),
      z.record(z.string(), z.string().max(80)),
    ])
    .optional()
    .describe(
      'Ordered list or record of component stack IDs to hydrate into the shell slots (e.g., ["kpi-4-col", "area-chart-overview", "data-table-full-crud", "recent-sales-feed"]). Also accepts category shorthands: "kpi", "chart", "table", "form", "overlay".',
    ),
  environment: z
    .enum(['html', 'astro', 'react', 'vue', 'svelte'])
    .optional()
    .describe('Markup stays HTML; this only changes controllerScript delivery. Defaults to html.'),
  title: z
    .string()
    .max(120)
    .optional()
    .describe('Shell header title. Without headerId, sidebar-16, topbar-shell and the saas-multi-tenant, saas-settings-billing, saas-inbox-triage and editorial-portal shells ignore it.'),
  density: z
    .enum(['compact', 'standard', 'comfortable'])
    .optional()
    .describe('Optical spacing density mode. Defaults to standard.'),
  includeController: z
    .boolean()
    .optional()
    .describe('When true, append Basecoat scripts (html: script src tags; other environments: imports) and expose controllerScript.'),
  list: z
    .boolean()
    .optional()
    .describe('When true, return compact catalog summary of shells and stacks by category with a one-shot example call.'),
};

export type ComposeStackInput = z.infer<z.ZodObject<typeof composeStackInputShape>>;

export interface ComposeStackOutput {
  list?: boolean;
  shellId: string;
  headerId?: string;
  appliedStacks: string[];
  density: 'compact' | 'standard' | 'comfortable';
  environment?: 'html' | 'astro' | 'react' | 'vue' | 'svelte';
  componentsUsed: string[];
  fsmContracts: string[];
  dependencies: { js: string[]; css?: string[] };
  controllerScript?: string;
  chartBlueprints?: Array<{ dataChart: string; chartId: string }>;
  html: string;
  availableStacksByCategory: Record<string, string[]>;
  nextStep: string;
}

export interface ComposeStackListOutput {
  list: true;
  totalStacks: number;
  shells: string[];
  stacksByCategory: Record<string, string[]>;
  exampleCall: {
    shellId: string;
    stacks: string[];
    includeController: boolean;
  };
  nextStep: string;
}

const STACK_ALIASES: Record<string, string> = Object.assign(Object.create(null), {
  'kpi-4-col': 'kpi-4-col',
  'kpi-4-col-delta': 'kpi-4-col-delta',
  'area-chart-overview': 'area-chart-overview',
  'area-revenue-stack': 'area-revenue-stack',
  'data-table-full-crud': 'data-table-full-crud',
  'recent-sales-feed': 'recent-sales-feed',
  'recent-sales': 'recent-sales-feed',
  'detail-drawer': 'detail-drawer',
  'detail-inspector-drawer': 'detail-inspector-drawer',
  kpi: 'kpi-4-col-delta',
  chart: 'area-revenue-stack',
  table: 'data-table-full-crud',
  form: 'field-group-settings',
  overlay: 'detail-inspector-drawer',
  drawer: 'detail-inspector-drawer',
  header: 'breadcrumb-command-header',
  ai: 'agent-chat-scroller-stack',
  agent: 'agent-chat-scroller-stack',
  chat: 'agent-chat-scroller-stack',
  trace: 'agent-reasoning-trace-stack',
  composer: 'agent-composer-attachments-stack',
  questionnaire: 'agent-hitl-questionnaire-stack',
  billing: 'saas-billing-usage-stack',
  rbac: 'saas-rbac-team-members-stack',
  team: 'saas-rbac-team-members-stack',
  webhooks: 'saas-api-keys-webhooks-stack',
  calendar: 'saas-schedule-calendar-stack',
  onboarding: 'saas-onboarding-accordion-stack',
  toolbar: 'saas-filter-command-toolbar-stack',
  preferences: 'saas-profile-preferences-form-stack',
  audit: 'saas-audit-log-inspector-stack',
});

const CANONICAL_SLOT_MAP: Record<string, string> = Object.assign(Object.create(null), {
  'kpi-4-col': 'kpi',
  'kpi-4-col-delta': 'kpi',
  'kpi-sparkline-grid': 'kpi',
  'kpi-compact-strip': 'kpi',
  'kpi-progress-goals': 'kpi',
  kpi: 'kpi',
  'saas-billing-usage-stack': 'kpi',
  billing: 'kpi',
  'area-chart-overview': 'chart',
  'area-revenue-stack': 'chart',
  'bar-comparison-stack': 'chart',
  'radial-gauge-stack': 'chart',
  'mixed-analytics-grid': 'chart',
  chart: 'chart',
  'agent-chat-scroller-stack': 'chart',
  ai: 'chart',
  agent: 'chart',
  chat: 'chart',
  'data-table-full-crud': 'table',
  'activity-feed-table': 'table',
  'expandable-row-table': 'table',
  table: 'table',
  'saas-rbac-team-members-stack': 'table',
  rbac: 'table',
  team: 'table',
  'saas-api-keys-webhooks-stack': 'table',
  webhooks: 'table',
  'saas-schedule-calendar-stack': 'table',
  calendar: 'table',
  'recent-sales-feed': 'recent-sales',
  'recent-sales': 'recent-sales',
  'detail-drawer': 'drawer',
  'detail-inspector-drawer': 'drawer',
  'command-palette-dialog': 'drawer',
  'multi-step-wizard-modal': 'drawer',
  'confirmation-alert-dialog': 'drawer',
  drawer: 'drawer',
  overlay: 'drawer',
  'agent-reasoning-trace-stack': 'drawer',
  trace: 'drawer',
  'saas-audit-log-inspector-stack': 'drawer',
  audit: 'drawer',
  'field-group-settings': 'form',
  'input-group-search-addons': 'form',
  'segmented-toggle-bar': 'form',
  'auth-card-stack': 'form',
  form: 'form',
  'agent-composer-attachments-stack': 'form',
  composer: 'form',
  'agent-hitl-questionnaire-stack': 'form',
  questionnaire: 'form',
  'saas-onboarding-accordion-stack': 'forms',
  onboarding: 'forms',
  'saas-profile-preferences-form-stack': 'form',
  preferences: 'form',
  'breadcrumb-command-header': 'header',
  'tabs-filter-header': 'header',
  'date-range-export-header': 'header',
  header: 'header',
  'saas-filter-command-toolbar-stack': 'header',
  toolbar: 'header',
});

const SLOT_CANDIDATES: Record<string, string[]> = Object.assign(Object.create(null), {
  kpi: ['kpi', 'metrics', 'billing'],
  metrics: ['metrics', 'kpi', 'billing'],
  chart: ['chart', 'charts', 'stream'],
  charts: ['charts', 'chart', 'stream'],
  table: ['table', 'api-keys', 'schedule'],
  'recent-sales': ['recent-sales'],
  drawer: ['drawer', 'overlays', 'trace', 'audit'],
  overlay: ['overlays', 'drawer'],
  overlays: ['overlays', 'drawer'],
  form: ['form', 'forms', 'composer', 'questionnaire', 'onboarding'],
  forms: ['forms', 'form', 'onboarding'],
  header: ['header', 'topbar', 'toolbar'],
  topbar: ['topbar', 'header', 'toolbar'],
});

function resolveStack(idOrAlias: string): ComponentStackItem | undefined {
  const normalized = idOrAlias.toLowerCase();
  const aliased = STACK_ALIASES[normalized] ?? idOrAlias;
  return (
    stacksCatalog.stacks.find(s => s.id === aliased) ??
    stacksCatalog.stacks.find(s => s.id.toLowerCase() === normalized) ??
    stacksCatalog.stacks.find(s => s.id === idOrAlias)
  );
}

function findSlot(html: string, slotName: string): [start: number, end: number] | undefined {
  const escaped = slotName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `<([a-zA-Z0-9\\-]+)([^>]*\\bdata-slot=["']${escaped}["'][^>]*)>`,
    'i',
  );
  const match = regex.exec(html);
  if (!match) return undefined;

  const startIndex = match.index;
  const tagName = match[1]!.toLowerCase();
  const startTagEnd = startIndex + match[0].length;

  if (match[0].endsWith('/>')) return [startIndex, startTagEnd];

  let depth = 1;
  const openOrClose = new RegExp(`<\/${tagName}[^>]*>|<${tagName}\\b[^>]*>`, 'gi');
  openOrClose.lastIndex = startTagEnd;

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = openOrClose.exec(html)) !== null) {
    if (tagMatch[0].startsWith('</')) {
      depth--;
      if (depth === 0) return [startIndex, tagMatch.index + tagMatch[0].length];
    } else {
      if (!tagMatch[0].endsWith('/>')) depth++;
    }
  }

  return undefined;
}

/**
 * Puts a stack into the first matching slot. A region that overlaps an already placed
 * stack is kept and the new stack goes after it, in call order.
 */
function placeInSlot(
  html: string,
  slotNames: string[],
  stackHtml: string,
  placed: readonly string[],
): { html: string; replaced: boolean } {
  for (const name of slotNames) {
    // main-content is <main> itself: the caller only ever inserts inside it.
    if (name.toLowerCase() === 'main-content') continue;
    const region = findSlot(html, name);
    if (!region) continue;
    let [start, end] = region;
    let taken = false;
    for (const prev of placed) {
      // Every copy counts: the same stack may be placed twice.
      for (let at = html.indexOf(prev); at !== -1; at = html.indexOf(prev, at + 1)) {
        if (at < end && at + prev.length > start) {
          end = Math.max(end, at + prev.length);
          taken = true;
        }
      }
    }
    if (!taken) {
      return { html: html.slice(0, start) + stackHtml + html.slice(end), replaced: true };
    }
    let next: string | undefined;
    while ((next = placed.find(prev => html.startsWith(prev, end + 1)))) end += 1 + next.length;
    return { html: `${html.slice(0, end)}\n${stackHtml}${html.slice(end)}`, replaced: true };
  }
  return { html, replaced: false };
}

function insertInsideSlot(
  html: string,
  slotName: string,
  contentToInsert: string,
): { html: string; inserted: boolean } {
  const regex = new RegExp(
    `<([a-zA-Z0-9\\-]+)([^>]*\\bdata-slot=["']${slotName}["'][^>]*)>`,
    'i',
  );
  const match = regex.exec(html);
  if (!match) return { html, inserted: false };

  const tagName = match[1]!.toLowerCase();
  const startTagEnd = match.index + match[0].length;
  let depth = 1;
  const openOrClose = new RegExp(`<\/${tagName}[^>]*>|<${tagName}\\b[^>]*>`, 'gi');
  openOrClose.lastIndex = startTagEnd;

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = openOrClose.exec(html)) !== null) {
    if (tagMatch[0].startsWith('</')) {
      depth--;
      if (depth === 0) {
        const closingTagStart = tagMatch.index;
        return {
          html:
            html.slice(0, closingTagStart) +
            '\n' +
            contentToInsert +
            '\n' +
            html.slice(closingTagStart),
          inserted: true,
        };
      }
    } else {
      if (!tagMatch[0].endsWith('/>')) depth++;
    }
  }

  return { html, inserted: false };
}

function deduplicateToaster(html: string): string {
  let seen = false;
  return html.replace(/<div\b[^>]*\bid=["']toaster["'][^>]*>[\s\S]*?<\/div>\s*/gi, match => {
    if (!seen) {
      seen = true;
      return match;
    }
    return '';
  });
}

function extractChartBlueprints(html: string, stacks: readonly string[]): Array<{ dataChart: string; chartId: string }> {
  const hints: Array<{ dataChart: string; chartId: string }> = [];
  const seen = new Set<string>();
  const chartType = (raw: string): string => {
    const low = raw.toLowerCase();
    if (low.includes('pie') || low.includes('donut')) return 'pie-donut-text';
    if (low.includes('bar')) return 'bar-multiple';
    if (low.includes('line')) return 'line-multiple';
    if (low.includes('radial') || low.includes('gauge')) return 'radial-text';
    return 'area-gradient';
  };
  for (const m of html.matchAll(/data-chart=["']([^"']+)["']/gi)) {
    const mount = m[1]!;
    if (!seen.has(mount)) {
      seen.add(mount);
      hints.push({ dataChart: mount, chartId: chartType(mount) });
    }
  }
  if (hints.length === 0 && stacks.some(id => id.includes('chart') || id.includes('area-') || id.includes('bar-') || id.includes('radial-'))) {
    const sample = stacks.find(id => id.includes('chart') || id.includes('area-') || id.includes('bar-') || id.includes('radial-'))!;
    hints.push({ dataChart: sample, chartId: chartType(sample) });
  }
  return hints;
}

function buildControllerScript(jsDeps: readonly string[], environment: string): string | undefined {
  const modules = new Set<string>();
  for (const dep of jsDeps) {
    const bare = dep.replace(/^basecoat-css\//, '').replace(/\.min\.js$|\.js$/, '');
    if (bare && bare !== 'basecoat' && bare !== 'all') {
      modules.add(bare);
    }
  }
  if (jsDeps.length === 0) return undefined;
  const names = ['basecoat', ...[...modules].sort()];
  // A classic page script cannot hold bare import statements.
  if (environment === 'html') {
    return names.map(n => `<script src="/assets/${n}.min.js" defer></script>`).join('\n');
  }
  const imports = names.map(n => `import "basecoat-css/${n}";`);
  if (environment === 'react') {
    return `// Mount once client-side in effect:\n${imports.join('\n')}`;
  }
  return `<script>\n${imports.map(line => `  ${line}`).join('\n')}\n</script>`;
}

/**
 * Keeps a composition inside the stage budget without cutting it: drops the stack list,
 * then line indentation, then refuses.
 */
export function fitComposeStackOutput(
  out: ComposeStackOutput | ComposeStackListOutput,
): ComposeStackOutput | ComposeStackListOutput {
  const size = (value: unknown) => byteLength(JSON.stringify(value));
  if (!('html' in out) || size(out) <= DEFAULT_STAGE_MAX_BYTES) return out;
  const fitted = {
    ...out,
    availableStacksByCategory: {},
    nextStep: `${out.nextStep} Stack list omitted for size; list=true returns it.`,
  };
  if (size(fitted) > DEFAULT_STAGE_MAX_BYTES) {
    // <pre> and <textarea> keep their whitespace.
    fitted.html = fitted.html.replace(/(<(pre|textarea)\b[\s\S]*?<\/\2>)|^[ \t]+/gim, (_match, kept?: string) => kept ?? '');
  }
  if (size(fitted) > DEFAULT_STAGE_MAX_BYTES) {
    throw new Error(
      `Composed page is ${size(fitted)} bytes, over the ${DEFAULT_STAGE_MAX_BYTES} byte limit. Pass fewer stacks per call.`,
    );
  }
  return fitted;
}

export function runComposeStack(input: ComposeStackInput & { list: true }): ComposeStackListOutput;
export function runComposeStack(input: ComposeStackInput): ComposeStackOutput;
export function runComposeStack(input: ComposeStackInput): ComposeStackOutput | ComposeStackListOutput {
  const availableStacksByCategory: Record<string, string[]> = {};
  for (const cat of stacksCatalog.categories) {
    availableStacksByCategory[cat] = stacksCatalog.stacks
      .filter(s => s.category === cat)
      .map(s => s.id);
  }

  if (input.list) {
    return {
      list: true,
      totalStacks: stacksCatalog.totalStacks,
      shells: availableStacksByCategory['shell-stacks'] ?? [],
      stacksByCategory: availableStacksByCategory,
      exampleCall: {
        shellId: 'inset-shell',
        stacks: ['kpi-4-col-delta', 'area-revenue-stack', 'data-table-full-crud'],
        includeController: true,
      },
      nextStep: 'Pass shellId and stacks[] (with includeController: true) to generate composed HTML.',
    };
  }

  const shellStacks = stacksCatalog.stacks.filter(s => s.category === 'shell-stacks');
  const validShellIds = shellStacks.map(s => s.id);
  const findShellStack = (candidate?: string): ComponentStackItem | undefined => {
    if (!candidate) return undefined;
    const norm = candidate.trim().toLowerCase();
    return shellStacks.find(s => s.id === candidate || s.id.toLowerCase() === norm);
  };

  let effectiveStacks = input.stacks;
  let promotedShellId: string | undefined;
  let hasExplicitShell = Boolean(
    input.shellId || input.id || input.componentId || input.name || input.shell,
  );

  if (!hasExplicitShell && input.stack) {
    const shellFromStack = findShellStack(input.stack);
    if (shellFromStack) {
      promotedShellId = shellFromStack.id;
      hasExplicitShell = true;
    }
  }

  if (input.stack && !promotedShellId) {
    if (Array.isArray(effectiveStacks)) {
      effectiveStacks = [input.stack, ...effectiveStacks];
    } else if (effectiveStacks === undefined) {
      effectiveStacks = [input.stack];
    }
  }

  if (!hasExplicitShell && Array.isArray(effectiveStacks)) {
    const matchedShell = effectiveStacks.map(findShellStack).find(Boolean);
    if (matchedShell) {
      promotedShellId = matchedShell.id;
      hasExplicitShell = true;
      const remaining = effectiveStacks.filter(id => findShellStack(id)?.id !== matchedShell.id);
      effectiveStacks = remaining.length > 0 ? remaining : undefined;
    }
  }

  const rawShellId =
    input.shellId ??
    input.id ??
    input.componentId ??
    input.name ??
    input.shell ??
    promotedShellId ??
    'sidebar-01';
  const shell = findShellStack(rawShellId);
  if (!shell) {
    throw new Error(
      `Unknown shell ID: "${rawShellId}". Valid shell IDs: ${validShellIds.join(', ')}`,
    );
  }

  const headerStacks = stacksCatalog.stacks.filter(s => s.category === 'header-stacks');
  const validHeaderIds = headerStacks.map(s => s.id);

  let resolvedHeaderId: string | undefined = undefined;
  let headerStack: ComponentStackItem | undefined = undefined;
  if (input.headerId) {
    const rawHeaderId =
      STACK_ALIASES[input.headerId.toLowerCase()] ?? input.headerId;
    headerStack = headerStacks.find(s => s.id === rawHeaderId);
    if (!headerStack) {
      throw new Error(
        `Unknown header stack ID: "${input.headerId}". Valid header IDs: ${validHeaderIds.join(', ')}`,
      );
    }
    resolvedHeaderId = headerStack.id;
  }

  let composedHtml = shell.html;
  const appliedStacks: string[] = [];
  const componentsUsed = new Set<string>(shell.components);
  const fsmContracts = new Set<string>(shell.fsmContracts);
  const jsDependencies = new Set<string>(shell.dependencies?.js ?? []);

  const placed: string[] = [];

  // Hydrate header if specified
  if (headerStack) {
    const headerReplace = placeInSlot(composedHtml, ['header'], headerStack.html, placed);
    if (headerReplace.replaced) {
      composedHtml = headerReplace.html;
    } else {
      const headerInsert = insertInsideSlot(composedHtml, 'main-content', headerStack.html);
      if (headerInsert.inserted) composedHtml = headerInsert.html;
    }
    placed.push(headerStack.html);
    appliedStacks.push(headerStack.id);
    for (const c of headerStack.components) componentsUsed.add(c);
    for (const f of headerStack.fsmContracts) fsmContracts.add(f);
    for (const js of headerStack.dependencies?.js ?? []) jsDependencies.add(js);
  }

  // Determine stack items to hydrate
  interface HydrationTarget {
    targetSlot: string;
    stackId: string;
  }
  const itemsToHydrate: HydrationTarget[] = [];

  if (effectiveStacks === undefined) {
    if (!hasExplicitShell && !input.headerId) {
      // Empty object call: default shell sidebar-01 with default hydrated stacks
      const defaultStackIds = ['kpi-4-col', 'area-chart-overview', 'data-table-full-crud'];
      for (const id of defaultStackIds) {
        const slot = CANONICAL_SLOT_MAP[id] ?? 'main-content';
        itemsToHydrate.push({ targetSlot: slot, stackId: id });
      }
    }
  } else if (Array.isArray(effectiveStacks)) {
    for (const rawStackId of effectiveStacks) {
      const slot = CANONICAL_SLOT_MAP[rawStackId.toLowerCase()] ?? 'main-content';
      itemsToHydrate.push({ targetSlot: slot, stackId: rawStackId });
    }
  } else if (typeof effectiveStacks === 'object') {
    const entries = Object.entries(effectiveStacks);
    if (input.stack && !promotedShellId) {
      entries.unshift([CANONICAL_SLOT_MAP[input.stack.toLowerCase()] ?? 'main-content', input.stack]);
    }
    for (const [slot, rawStackId] of entries) {
      itemsToHydrate.push({ targetSlot: slot, stackId: rawStackId });
    }
  }

  // Hydrate content stacks
  for (const { targetSlot, stackId } of itemsToHydrate) {
    const stack = resolveStack(stackId);
    if (!stack) {
      const validIds = stacksCatalog.stacks
        .filter(s => s.category !== 'shell-stacks')
        .map(s => s.id);
      throw new Error(
        `Unknown stack ID: "${stackId}". Valid stack IDs: ${validIds.join(', ')} (or shorthands: ${Object.keys(STACK_ALIASES).join(', ')})`,
      );
    }

    if (stack.category === 'shell-stacks') {
      throw new Error(`"${stack.id}" is a shell ID: pass it as shellId, not in stacks.`);
    }

    const candidateSlots =
      SLOT_CANDIDATES[targetSlot.toLowerCase()] ??
      (stack.slotTarget ? [targetSlot, stack.slotTarget] : [targetSlot]);

    if (targetSlot === 'drawer' || targetSlot === 'overlay' || stack.slotTarget === 'overlays') {
      const slotReplace = placeInSlot(composedHtml, candidateSlots, stack.html, placed);
      if (slotReplace.replaced) {
        composedHtml = slotReplace.html;
      } else {
        const overlayInsert = insertInsideSlot(composedHtml, 'overlays', stack.html);
        if (overlayInsert.inserted) {
          composedHtml = overlayInsert.html;
        } else {
          const lastDiv = composedHtml.lastIndexOf('</div>');
          if (lastDiv !== -1) {
            composedHtml =
              composedHtml.slice(0, lastDiv) +
              '\n' +
              stack.html +
              '\n' +
              composedHtml.slice(lastDiv);
          } else {
            composedHtml += '\n' + stack.html;
          }
        }
      }
    } else {
      const slotReplace = placeInSlot(composedHtml, candidateSlots, stack.html, placed);
      if (slotReplace.replaced) {
        composedHtml = slotReplace.html;
      } else {
        const mainInsert = insertInsideSlot(composedHtml, 'main-content', stack.html);
        if (mainInsert.inserted) {
          composedHtml = mainInsert.html;
        } else {
          const lastDiv = composedHtml.lastIndexOf('</div>');
          if (lastDiv !== -1) {
            composedHtml =
              composedHtml.slice(0, lastDiv) +
              '\n' +
              stack.html +
              '\n' +
              composedHtml.slice(lastDiv);
          } else {
            composedHtml += '\n' + stack.html;
          }
        }
      }
    }

    placed.push(stack.html);
    appliedStacks.push(stack.id);
    for (const c of stack.components) componentsUsed.add(c);
    for (const f of stack.fsmContracts) fsmContracts.add(f);
    for (const js of stack.dependencies?.js ?? []) jsDependencies.add(js);
  }

  // Inject title if specified
  if (input.title) {
    const title = input.title.replace(/[&<>"]/g, c => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
    if (/<span class="font-medium text-foreground">[^<]+<\/span>/i.test(composedHtml)) {
      composedHtml = composedHtml.replace(
        /<span class="font-medium text-foreground">[^<]+<\/span>/i,
        () => `<span class="font-medium text-foreground">${title}</span>`,
      );
    } else if (/<h1[^>]*>[^<]+<\/h1>/i.test(composedHtml)) {
      composedHtml = composedHtml.replace(
        /<h1([^>]*)>[^<]+<\/h1>/i,
        (_match, attrs: string) => `<h1${attrs}>${title}</h1>`,
      );
    }
  }

  // Apply optical density adjustments & deduplicate #toaster across stacks
  composedHtml = deduplicateToaster(composedHtml);
  const density = input.density ?? 'standard';
  if (density === 'compact') {
    composedHtml = composedHtml
      .replace(/\bp-6\b/g, 'p-4')
      .replace(/\bgap-6\b/g, 'gap-4')
      .replace(/\bh-14\b/g, 'h-12')
      .replace(/\bpx-6\b/g, 'px-4');
  } else if (density === 'comfortable') {
    composedHtml = composedHtml
      .replace(/\bp-6\b/g, 'p-8')
      .replace(/\bgap-6\b/g, 'gap-8');
  }

  const environment = input.environment ?? 'html';
  const sortedJs = Array.from(jsDependencies).sort();
  const controllerScript = input.includeController ? buildControllerScript(sortedJs, environment) : undefined;
  if (controllerScript && environment !== 'react') {
    composedHtml = `${composedHtml}\n${controllerScript}`;
  }
  const chartBlueprints = extractChartBlueprints(composedHtml, appliedStacks);

  return {
    shellId: shell.id,
    headerId: resolvedHeaderId,
    appliedStacks,
    density,
    environment,
    componentsUsed: Array.from(componentsUsed).sort(),
    fsmContracts: Array.from(fsmContracts).sort(),
    dependencies: {
      js: sortedJs,
    },
    ...(controllerScript ? { controllerScript } : {}),
    ...(chartBlueprints.length > 0 ? { chartBlueprints } : {}),
    html: composedHtml,
    availableStacksByCategory,
    nextStep:
      "Stack composed successfully. Call 'basecoat_quality_inspector' with html to verify accessibility and token compliance, or retrieve charts via 'basecoat_get_chart_blueprint'.",
  };
}
