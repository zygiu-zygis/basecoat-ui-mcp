// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { getBlock, getCompiledRegistry } from '../macros/registry.js';
import type { CompiledMacroRegistry, MacroBlock, Recipe } from '../macros/types.js';
import { assertDetailBudget, MAX_DETAIL_BYTES, responseBytes } from './budget.js';
import { stacksCatalog } from './compose-stack.js';
import { suggestIds } from './suggest.js';

export interface PageBlueprintEntry {
  id: string;
  title?: string;
  description?: string;
  intro?: string;
  shellKind?: 'editorial' | 'marketing' | 'auth' | 'workspace';
  saasArchetype?: 'saas-ai-agent' | 'saas-analytics' | 'saas-data-crud' | 'saas-settings-billing' | 'saas-split-inbox' | 'saas-general';
  primary_goal?: string[];
  information_architecture?: string[];
  required_content_inventory?: string[];
  controls_and_interactions?: string[];
  states_and_edge_cases?: string[];
  responsive_behavior?: string[];
  anti_slop_requirements?: string[];
  suggested_component_ids?: string[];
}

interface PageArchitecturesCatalog {
  schemaVersion: number;
  source: string;
  totalPages: number;
  pages: Record<string, PageBlueprintEntry>;
}

function loadPageBlueprints(): PageArchitecturesCatalog {
  const urlPath = fileURLToPath(new URL('../data/catalog/page-architectures.json', import.meta.url));
  if (existsSync(urlPath)) {
    return JSON.parse(readFileSync(urlPath, 'utf-8')) as PageArchitecturesCatalog;
  }
  const altPath = urlPath.includes('/dist/')
    ? urlPath.replace('/dist/', '/src/')
    : urlPath.replace('/src/', '/dist/');
  if (existsSync(altPath)) {
    return JSON.parse(readFileSync(altPath, 'utf-8')) as PageArchitecturesCatalog;
  }
  return JSON.parse(readFileSync(urlPath, 'utf-8')) as PageArchitecturesCatalog;
}

export const pageBlueprintsCatalog: PageArchitecturesCatalog = loadPageBlueprints();

export const pageArchitectInputShape = {
  pageId: z
    .string()
    .max(120)
    .optional()
    .describe('Blueprint page ID from the 211-page catalog (e.g. "news-article", "analytics-dashboard", "about-company-page").'),
  list: z
    .boolean()
    .optional()
    .describe('When true, list matching page blueprint IDs in one call (or paginate with limit<=60 & offset).'),
  shellKind: z
    .enum(['editorial', 'marketing', 'auth', 'workspace'])
    .optional()
    .describe('Filter blueprints by shellKind when list=true.'),
  saasArchetype: z
    .enum(['saas-ai-agent', 'saas-analytics', 'saas-data-crud', 'saas-settings-billing', 'saas-split-inbox', 'saas-general'])
    .optional()
    .describe('Filter workspace blueprints by saasArchetype when list=true.'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(250)
    .optional()
    .describe('Maximum blueprint IDs returned when list=true (omit for all matching IDs in one call; <=60 uses detail budget).'),
  offset: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Pagination offset when list=true (default 0).'),
  intent: z
    .string()
    .max(200)
    .optional()
    .describe('User or business intent for page scaffolding (e.g. "workspace-dashboard", "executive-dashboard", "sidebar-07", "data-table-detail", "auth-split-flow").'),
  query: z
    .string()
    .max(200)
    .optional()
    .describe('Search keyword alias for intent or block lookup.'),
  recipe: z
    .string()
    .max(80)
    .optional()
    .describe('Macro recipe identifier to resolve directly (e.g. "workspace-dashboard", "workspace-detail", "workspace-settings", "auth-split-flow").'),
  block: z
    .string()
    .max(80)
    .optional()
    .describe('Specific block identifier or pattern to retrieve scaffold for (e.g. "sidebar-01".."sidebar-16", "dashboard-01".."dashboard-07", "login-01").'),
  id: z
    .string()
    .max(80)
    .optional()
    .describe('Alternative recipe or block identifier alias matching id or recipe.'),
  componentId: z
    .string()
    .max(80)
    .optional()
    .describe('Alternative recipe or block identifier alias.'),
  name: z
    .string()
    .max(80)
    .optional()
    .describe('Alternative recipe or block identifier alias.'),
  environment: z
    .enum(['html', 'astro', 'react', 'vue', 'svelte'])
    .optional()
    .describe('Accepted, unused: the scaffold is HTML.'),
  density: z
    .enum(['comfortable', 'compact'])
    .optional()
    .describe('Visual layout density: "comfortable" (standard SaaS spacing, p-6/h-14) or "compact" (dense data tools, p-4/h-12).'),
};

export type PageArchitectInput = z.infer<z.ZodObject<typeof pageArchitectInputShape>>;

const INTENT_MAP: Array<{ id: string; keywords: string[]; label: string; scaffoldVariant?: string }> = [
  {
    id: 'workspace-dashboard',
    label: 'Workspace Dashboard',
    keywords: [
      'dashboard',
      'workspace',
      'metrics',
      'analytics',
      'kpi',
      'overview',
      'admin',
      'home',
      'executive-dashboard',
      'executive',
      'ecommerce-overview',
      'ecommerce',
      'analytics-workspace',
    ],
  },
  {
    id: 'auth-split-flow',
    label: 'Auth Split-Screen',
    keywords: ['split', 'split-screen', 'auth-split', 'onboarding', 'branded-auth', 'two-column-auth'],
  },
  {
    id: 'workspace-detail',
    label: 'Data Table Detail',
    keywords: [
      'detail',
      'drawer',
      'inspection',
      'table-detail',
      'master-detail',
      'slide-over',
      'data-table-detail',
      'data-table',
      'tasks',
    ],
  },
  {
    id: 'workspace-settings',
    label: 'Workspace Settings',
    keywords: [
      'settings',
      'preferences',
      'account',
      'profile',
      'billing',
      'configuration',
      'settings-split-screen',
    ],
  },
  {
    id: 'data-records',
    label: 'Data Records Table',
    keywords: ['records', 'table', 'list', 'crud', 'datagrid', 'filter', 'pagination'],
  },
  {
    id: 'auth-flow',
    label: 'Auth Sign-In / Sign-Up',
    keywords: ['auth', 'login', 'signin', 'sign-in', 'signup', 'sign-up', 'password'],
  },
  {
    id: 'marketing-pricing',
    label: 'Marketing Pricing',
    keywords: ['pricing', 'marketing', 'tiers', 'plans', 'landing', 'waitlist'],
  },
];

// Null-prototype: the key is caller input.
const RECIPE_ALIASES: Record<string, { recipeId: string; label: string; variant: string }> = Object.assign(Object.create(null), {
  'executive-dashboard': { recipeId: 'workspace-dashboard', label: 'Executive Dashboard', variant: 'executive-dashboard' },
  'dashboard': { recipeId: 'workspace-dashboard', label: 'Executive Dashboard', variant: 'executive-dashboard' },
  'ecommerce-overview': { recipeId: 'workspace-dashboard', label: 'E-commerce Overview', variant: 'ecommerce-overview' },
  'ecommerce': { recipeId: 'workspace-dashboard', label: 'E-commerce Overview', variant: 'ecommerce-overview' },
  'analytics-workspace': { recipeId: 'workspace-dashboard', label: 'Analytics Workspace', variant: 'analytics-workspace' },
  'analytics': { recipeId: 'workspace-dashboard', label: 'Analytics Workspace', variant: 'analytics-workspace' },
  'data-table-detail': { recipeId: 'workspace-detail', label: 'Data Table Detail', variant: 'data-table-detail' },
  'data-table': { recipeId: 'workspace-detail', label: 'Data Table Detail', variant: 'data-table-detail' },
  'table-detail': { recipeId: 'workspace-detail', label: 'Data Table Detail', variant: 'data-table-detail' },
  'tasks': { recipeId: 'workspace-detail', label: 'Data Table Detail', variant: 'data-table-detail' },
  'settings-split-screen': { recipeId: 'workspace-settings', label: 'Settings Split-Screen', variant: 'settings-split-screen' },
  'settings': { recipeId: 'workspace-settings', label: 'Settings Split-Screen', variant: 'settings-split-screen' },
});

function tokenize(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);
}

function formatRecipeLabel(id: string): string {
  const alias = RECIPE_ALIASES[id];
  if (alias) return alias.label;
  const known = INTENT_MAP.find(m => m.id === id);
  if (known) return known.label;
  return id
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function resolveRecipe(
  registry: CompiledMacroRegistry,
  recipeParam?: string,
  intentParam?: string,
): { recipe: Recipe; label: string; resultId?: string; variant: string } | null {
  const recipesById = new Map<string, Recipe>();
  for (const r of Object.values(registry.recipes)) {
    recipesById.set(r.id, r);
  }

  if (recipeParam) {
    const clean = recipeParam.trim().toLowerCase();
    const direct = recipesById.get(clean);
    if (direct) {
      return { recipe: direct, label: formatRecipeLabel(direct.id), variant: direct.id };
    }
    const alias = RECIPE_ALIASES[clean];
    if (alias && recipesById.has(alias.recipeId)) {
      return { recipe: recipesById.get(alias.recipeId)!, label: alias.label, resultId: clean, variant: alias.variant };
    }
    const byMatch = INTENT_MAP.find(
      m => m.id === clean || m.label.toLowerCase() === clean || m.keywords.includes(clean),
    );
    if (byMatch && recipesById.has(byMatch.id)) {
      return { recipe: recipesById.get(byMatch.id)!, label: byMatch.label, variant: byMatch.id };
    }
  }

  if (intentParam && intentParam.trim().length > 0) {
    const cleanIntent = intentParam.trim().toLowerCase();
    if (recipesById.has(cleanIntent)) {
      return { recipe: recipesById.get(cleanIntent)!, label: formatRecipeLabel(cleanIntent), variant: cleanIntent };
    }
    const alias = RECIPE_ALIASES[cleanIntent];
    if (alias && recipesById.has(alias.recipeId)) {
      return { recipe: recipesById.get(alias.recipeId)!, label: alias.label, variant: alias.variant };
    }

    const tokens = tokenize(intentParam);
    const joined = tokens.join('-');
    if (recipesById.has(joined)) {
      return { recipe: recipesById.get(joined)!, label: formatRecipeLabel(joined), variant: joined };
    }
    const joinedAlias = RECIPE_ALIASES[joined];
    if (joinedAlias && recipesById.has(joinedAlias.recipeId)) {
      return { recipe: recipesById.get(joinedAlias.recipeId)!, label: joinedAlias.label, variant: joinedAlias.variant };
    }

    let best: { id: string; label: string; score: number; variant?: string } | undefined;
    for (const [aliasKey, aliasVal] of Object.entries(RECIPE_ALIASES)) {
      if (cleanIntent === aliasKey || tokens.includes(aliasKey)) {
        if (recipesById.has(aliasVal.recipeId)) {
          best = { id: aliasVal.recipeId, label: aliasVal.label, score: 30, variant: aliasVal.variant };
          break;
        }
      }
    }

    if (!best) {
      for (const r of recipesById.values()) {
        const entry = INTENT_MAP.find(m => m.id === r.id) ?? {
          id: r.id,
          label: formatRecipeLabel(r.id),
          keywords: r.id.split('-'),
        };
        let score = 0;
        for (const token of tokens) {
          if (entry.id === token) score += 10;
          else if (entry.id.includes(token)) score += 5;
          if (entry.keywords.includes(token)) score += 6;
          else if (entry.keywords.some(k => k.includes(token) || token.includes(k))) score += 3;
        }
        if (tokens.includes('split') && entry.id === 'auth-split-flow') score += 8;
        if (tokens.includes('detail') && entry.id === 'workspace-detail') score += 8;
        if (tokens.includes('settings') && entry.id === 'workspace-settings') score += 8;
        if (score > 0 && (!best || score > best.score)) {
          best = { id: entry.id, label: entry.label, score, variant: entry.id };
        }
      }
    }

    if (best && recipesById.has(best.id)) {
      return { recipe: recipesById.get(best.id)!, label: best.label, variant: best.variant ?? best.id };
    }
  }

  return null;
}

function safeGetBlock(registry: CompiledMacroRegistry, refOrId: string): MacroBlock | undefined {
  try {
    return getBlock(registry, refOrId);
  } catch {
    return undefined;
  }
}

function resolveBlockByQuery(
  registry: CompiledMacroRegistry,
  query: string,
): MacroBlock | undefined {
  const clean = query.trim().toLowerCase();
  if (!clean) return undefined;
  const direct = safeGetBlock(registry, clean);
  if (direct) return direct;

  const tokens = tokenize(clean);
  if (tokens.length === 0) return undefined;

  let best: { block: MacroBlock; score: number } | undefined;
  for (const block of Object.values(registry.blocks)) {
    let score = 0;
    const blockIdTokens = tokenize(block.id);
    const roleTokens = tokenize(block.role);
    const familyTokens = tokenize(block.family);

    for (const t of tokens) {
      if (block.id === t) score += 10;
      else if (block.id.includes(t)) score += 5;
      if (blockIdTokens.includes(t)) score += 6;
      if (roleTokens.includes(t)) score += 4;
      if (familyTokens.includes(t)) score += 3;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { block, score };
    }
  }

  return best?.block;
}

function buildSemanticScaffold(
  variantOrRecipeId: string,
  density: 'comfortable' | 'compact',
  slotNames: string[],
): string {
  const pad = density === 'compact' ? 'p-4 gap-4' : 'p-6 gap-6';
  const hdr = density === 'compact' ? 'h-12 px-4' : 'h-14 px-6';
  const slotsComment = slotNames.slice(0, 3).map(s => `<!-- SLOT: ${s} -->`).join(' ');

  if (variantOrRecipeId.startsWith('auth')) {
    return `<main class="grid min-h-dvh grid-cols-1 lg:grid-cols-2 bg-background text-foreground"><section class="flex items-center justify-center ${pad}" data-slot="form"><!-- SLOT: form --> ${slotsComment}</section><aside class="hidden lg:flex bg-muted ${pad}" aria-label="Brand showcase" data-slot="hero"><!-- SLOT: hero --></aside></main>`;
  }

  const aside = `<aside class="sidebar group/sidebar" data-state="expanded" data-collapsible="tooltip" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Primary navigation" data-slot="nav"><!-- SLOT: nav --></aside>`;

  if (variantOrRecipeId === 'marketing-pricing') {
    return `<div class="min-h-dvh bg-background text-foreground"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><span class="font-semibold">Acme</span><nav aria-label="Nav" class="flex gap-4 text-sm"><!-- SLOT: nav --></nav></header><main class="grid grid-cols-1 md:grid-cols-3 ${pad}" data-slot="content"><!-- SLOT: pricing --> ${slotsComment}</main></div>`;
  }

  if (variantOrRecipeId === 'ecommerce-overview' || variantOrRecipeId === 'ecommerce') {
    return `<div class="min-h-dvh bg-background text-foreground flex">${aside}<div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumb" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>Store</span>/<span>Overview</span></nav><div class="flex gap-2" data-slot="header-actions"><!-- SLOT: actions --></div></header><main class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><section class="col-span-12 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" data-slot="metrics"><!-- SLOT: metrics --></section><section class="col-span-12 xl:col-span-8 card p-4" data-slot="sales-chart"><!-- SLOT: sales-chart --></section><section class="col-span-12 xl:col-span-4 card p-4" data-slot="top-products"><!-- SLOT: top-products --> ${slotsComment}</section></main></div></div>`;
  }

  if (variantOrRecipeId === 'analytics-workspace' || variantOrRecipeId === 'analytics') {
    return `<div class="min-h-dvh bg-background text-foreground flex">${aside}<div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumb" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>Analytics</span>/<span>Metrics</span></nav><div class="flex gap-2" data-slot="header-actions"><!-- SLOT: actions --></div></header><main class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><section class="col-span-12 flex justify-between gap-4" data-slot="filters"><!-- SLOT: filter-toolbar --></section><section class="col-span-12 lg:col-span-8 card p-4" data-slot="chart"><!-- SLOT: chart --></section><section class="col-span-12 lg:col-span-4 card p-4" data-slot="cohorts"><!-- SLOT: cohorts --> ${slotsComment}</section></main></div></div>`;
  }

  if (variantOrRecipeId === 'workspace-detail' || variantOrRecipeId === 'data-table-detail' || variantOrRecipeId === 'data-records' || variantOrRecipeId === 'table-detail' || variantOrRecipeId === 'tasks' || variantOrRecipeId === 'mail-workspace' || variantOrRecipeId === 'tasks-table-workspace') {
    return `<div class="min-h-dvh bg-background text-foreground flex">${aside}<div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumb" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>Admin</span>/<span>Records</span></nav><div class="flex gap-2" data-slot="header-actions"><!-- SLOT: actions --></div></header><main class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><section class="col-span-12 flex justify-between gap-4" data-slot="toolbar"><!-- SLOT: table-toolbar --></section><section class="col-span-12 lg:col-span-8 card overflow-x-auto" data-slot="table"><!-- SLOT: data-table --></section><section class="col-span-12 lg:col-span-4 card p-4" data-slot="drawer"><!-- SLOT: detail-drawer --> ${slotsComment}</section></main></div></div>`;
  }

  if (variantOrRecipeId === 'workspace-settings' || variantOrRecipeId === 'settings-split-screen' || variantOrRecipeId === 'settings') {
    return `<div class="min-h-dvh bg-background text-foreground flex">${aside}<div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumb" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>Settings</span>/<span>General</span></nav></header><main class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><nav aria-label="Settings nav" class="col-span-12 md:col-span-3 space-y-1" data-slot="settings-nav"><!-- SLOT: settings-nav --></nav><section class="col-span-12 md:col-span-9 card p-4" data-slot="settings-form"><!-- SLOT: settings-form --> ${slotsComment}</section></main></div></div>`;
  }

  // Default: Executive Dashboard / Workspace Dashboard
  return `<div class="min-h-dvh bg-background text-foreground flex">${aside}<div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumbs" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>App</span>/<span>Overview</span></nav><div class="flex gap-2" data-slot="header-actions"><!-- SLOT: actions --></div></header><main class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><section class="col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-slot="metrics"><!-- SLOT: metrics --></section><section class="col-span-12 lg:col-span-8 card p-4" data-slot="chart"><!-- SLOT: chart --></section><section class="col-span-12 lg:col-span-4 card p-4" data-slot="activity"><!-- SLOT: activity --> ${slotsComment}</section></main></div></div>`;
}

function buildBlockResult(
  block: MacroBlock,
  density: 'comfortable' | 'compact',
) {
  const slotTopology = block.slots.map(s => ({
    node: s.id,
    block: block.id,
    slot: s.id,
    acceptsSlots: s.accepts,
  }));
  const pad = density === 'compact' ? 'p-4 gap-4' : 'p-6 gap-6';
  const hdr = density === 'compact' ? 'h-12 px-4' : 'h-14 px-6';
  const explicitSlotMarkers = block.slots.length > 0
    ? block.slots.slice(0, 4).map(s => `<div data-slot="${s.id}"><!-- SLOT: ${s.id} --></div>`).join('')
    : `<!-- SLOT: ${block.id} -->`;
  let scaffoldHtml: string;
  if (block.id.startsWith('sidebar-') || block.id.includes('sidebar') || block.id.includes('nav')) {
    scaffoldHtml = `<aside class="sidebar group/sidebar" data-state="expanded" data-collapsible="tooltip" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Primary navigation" data-slot="nav">${explicitSlotMarkers}</aside>`;
  } else if (block.id.startsWith('dashboard-') || block.id.includes('dashboard')) {
    scaffoldHtml = `<div class="flex flex-1 flex-col ${pad}" data-slot="${block.id}">${explicitSlotMarkers}</div>`;
  } else if (block.id.includes('topbar') || block.id.includes('header')) {
    scaffoldHtml = `<header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Breadcrumb" class="breadcrumb text-sm flex gap-1 text-muted-foreground"><span>App</span>/<span>Overview</span></nav><div class="flex gap-2" data-slot="header-actions">${explicitSlotMarkers}</div></header>`;
  } else if (block.id.includes('card') || block.id.includes('table') || block.id.includes('chart') || block.id.includes('metric')) {
    scaffoldHtml = `<section class="card ${pad}" data-slot="${block.id}">${explicitSlotMarkers}</section>`;
  } else {
    scaffoldHtml = `<div class="${pad}" data-slot="${block.id}">${explicitSlotMarkers}</div>`;
  }

  const containerContract = {
    frame: block.layout?.frameRef ?? 'app-frame',
    gutter: density === 'compact' ? 'px-4 py-3 gap-4' : 'px-6 py-6 gap-6',
    grid: 'grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6',
    landmarks: { main: 1, h1: 1 },
  };

  let blockResult = {
    stage: '1-page-architect' as const,
    matched: true as const,
    recipe: block.id,
    block: block.id,
    role: block.role,
    family: block.family,
    density,
    containerContract,
    scaffoldHtml,
    emmet: (block.fragments[0]?.emmet ?? '').slice(0, 120),
    slotTopology: slotTopology.slice(0, 4),
    slots: block.slots.slice(0, 4).map(s => ({ id: s.id, accepts: s.accepts })),
    components: block.componentRefs.slice(0, 4),
    landmarks: block.landmarks,
    nextStep: 'Call basecoat_compose_stack or basecoat_rules_enforcer next before assembling markup.',
  };

  if (responseBytes(blockResult) <= MAX_DETAIL_BYTES) {
    return blockResult;
  }

  blockResult = {
    ...blockResult,
    emmet: (block.fragments[0]?.emmet ?? '').slice(0, 40),
    components: block.componentRefs.slice(0, 3),
    slotTopology: slotTopology.slice(0, 2),
    slots: block.slots.slice(0, 2).map(s => ({ id: s.id, accepts: s.accepts })),
    nextStep: 'Call basecoat_compose_stack or basecoat_rules_enforcer next.',
  };

  if (responseBytes(blockResult) <= MAX_DETAIL_BYTES) {
    return blockResult;
  }

  const minimalBlockResult = {
    ...blockResult,
    emmet: '',
    components: block.componentRefs.slice(0, 2),
    slotTopology: slotTopology.slice(0, 2),
    slots: block.slots.slice(0, 2).map(s => ({ id: s.id, accepts: s.accepts })),
    nextStep: 'Call basecoat_compose_stack or basecoat_rules_enforcer next.',
  };
  assertDetailBudget(minimalBlockResult);
  return minimalBlockResult;
}

function buildBlueprintScaffold(
  entry: PageBlueprintEntry,
  density: 'comfortable' | 'compact',
): string {
  const kind = entry.shellKind ?? 'workspace';
  const pad = density === 'compact' ? 'p-4 gap-4' : 'p-4 md:p-6 gap-6';
  const hdr = density === 'compact' ? 'h-12 px-4' : 'h-14 px-4 md:px-6';
  const label = entry.title ?? entry.id;
  if (kind === 'editorial') {
    return `<header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Primary navigation" class="flex items-center gap-4 text-sm"><!-- SLOT: nav --></nav></header><main id="main-content" class="mx-auto flex max-w-5xl flex-col ${pad}"><article class="typeset max-w-prose flex flex-col gap-4"><h1 class="text-3xl font-semibold tracking-tight">${label}</h1><!-- SLOT: content --></article><aside aria-label="Related context" class="card p-4" data-slot="related"><!-- SLOT: related --></aside></main><footer class="border-t border-border/60 px-4 py-6 text-sm text-muted-foreground"><!-- SLOT: footer --></footer>`;
  }
  if (kind === 'marketing') {
    return `<header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><nav aria-label="Primary navigation" class="flex items-center gap-4 text-sm"><!-- SLOT: nav --></nav></header><main id="main-content" class="mx-auto flex max-w-6xl flex-col ${pad}"><section class="flex flex-col gap-4" data-slot="hero"><h1 class="text-3xl font-semibold tracking-tight">${label}</h1><!-- SLOT: hero --></section><section class="grid grid-cols-1 md:grid-cols-12 gap-4" data-slot="content"><!-- SLOT: content --></section></main><footer class="border-t border-border/60 px-4 py-6 text-sm text-muted-foreground"><!-- SLOT: footer --></footer>`;
  }
  if (kind === 'auth') {
    return `<main id="main-content" class="grid min-h-dvh grid-cols-1 lg:grid-cols-2 bg-background text-foreground"><section class="flex items-center justify-center ${pad}" data-slot="form"><div class="card w-full max-w-md p-6"><h1 class="text-2xl font-semibold tracking-tight">${label}</h1><!-- SLOT: form --></div></section><aside class="hidden lg:flex bg-muted/50 ${pad}" aria-label="Brand showcase" data-slot="hero"><!-- SLOT: hero --></aside></main>`;
  }
  const arch = entry.saasArchetype ?? 'saas-general';
  if (arch === 'saas-ai-agent') {
    return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Agent sessions" data-slot="nav"><!-- SLOT: threads --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-lg font-semibold">${label}</h1></header><main id="main-content" class="grid lg:grid-cols-12 ${pad}" data-slot="content"><section class="lg:col-span-8 flex flex-col gap-4"><div class="message-scroller" data-slot="stream"><!-- SLOT: stream --></div><div data-slot="composer"><!-- SLOT: composer --></div></section><aside class="lg:col-span-4 card p-4 trace" data-state="open" aria-label="Trace" data-slot="trace"><!-- SLOT: trace --></aside></main></div></div>`;
  }
  if (arch === 'saas-analytics') {
    return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Primary nav" data-slot="nav"><!-- SLOT: nav --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-xl font-semibold">${label}</h1></header><main id="main-content" class="grid md:grid-cols-12 ${pad}" data-slot="content"><section class="col-span-12 grid sm:grid-cols-4 gap-4" data-slot="kpi"><!-- SLOT: kpi --></section><section class="col-span-12 lg:col-span-8 card p-4" data-slot="chart"><!-- SLOT: chart --></section><section class="col-span-12 lg:col-span-4 card p-4 overflow-x-auto" data-slot="table"><!-- SLOT: table --></section></main></div></div>`;
  }
  if (arch === 'saas-data-crud') {
    return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Primary nav" data-slot="nav"><!-- SLOT: nav --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-xl font-semibold">${label}</h1></header><main id="main-content" class="grid lg:grid-cols-12 ${pad}" data-slot="content"><section class="lg:col-span-8 card p-4 overflow-x-auto" data-slot="table"><!-- SLOT: data-table --></section><aside class="lg:col-span-4 card p-4" aria-label="Inspector" data-slot="drawer"><!-- SLOT: sheet --></aside></main></div></div>`;
  }
  if (arch === 'saas-settings-billing') {
    return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Settings" data-slot="nav"><!-- SLOT: settings-nav --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-xl font-semibold">${label}</h1></header><main id="main-content" class="mx-auto max-w-4xl flex flex-col ${pad}" data-slot="content"><section class="card p-6 field-group" data-slot="form"><!-- SLOT: field-group --></section></main></div></div>`;
  }
  if (arch === 'saas-split-inbox') {
    return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Queues" data-slot="nav"><!-- SLOT: nav --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-xl font-semibold">${label}</h1></header><main id="main-content" class="resizable grid lg:grid-cols-12 ${pad}" data-state="idle" data-slot="content"><section class="lg:col-span-5 scroll-area" data-slot="list"><!-- SLOT: queue --></section><section class="lg:col-span-7 card p-6" data-slot="detail"><!-- SLOT: detail --></section></main></div></div>`;
  }
  return `<div class="min-h-dvh bg-background text-foreground flex"><aside class="sidebar group/sidebar" data-state="expanded" data-collapsible="tooltip" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Primary navigation" data-slot="nav"><!-- SLOT: nav --></aside><div class="flex-1 min-w-0"><header class="flex ${hdr} items-center justify-between border-b border-border/60" data-slot="header"><h1 class="text-xl font-semibold tracking-tight">${label}</h1><!-- SLOT: actions --></header><main id="main-content" class="grid grid-cols-1 md:grid-cols-12 ${pad}" data-slot="content"><!-- SLOT: content --></main></div></div>`;
}

function resolvePageBlueprint(query: string): PageBlueprintEntry | undefined {
  const clean = query.trim().toLowerCase().replace(/^pages\//, '');
  if (!clean) return undefined;
  if (Object.hasOwn(pageBlueprintsCatalog.pages, clean)) return pageBlueprintsCatalog.pages[clean];

  const queryParts = tokenize(clean);
  if (queryParts.length === 0) return undefined;

  let best: { entry: PageBlueprintEntry; score: number } | undefined;
  for (const entry of Object.values(pageBlueprintsCatalog.pages)) {
    const idParts = tokenize(entry.id);
    const titleParts = tokenize(entry.title ?? '');
    const descParts = tokenize(entry.description ?? '');
    let score = 0;
    for (const part of queryParts) {
      if (entry.id === part) score += 12;
      else if (idParts.includes(part)) score += 7;
      else if (entry.id.includes(part)) score += 4;
      if (titleParts.includes(part)) score += 5;
      if (descParts.includes(part)) score += 2;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }
  return best && best.score >= 5 ? best.entry : undefined;
}

function buildBlueprintResult(
  entry: PageBlueprintEntry,
  density: 'comfortable' | 'compact',
) {
  const kind = entry.shellKind ?? 'workspace';
  const scaffoldHtml = buildBlueprintScaffold(entry, density);
  const clipList = (items: string[] | undefined, maxItems: number, maxLen: number) =>
    (items ?? []).slice(0, maxItems).map(s => (s.length <= maxLen ? s : s.slice(0, maxLen - 3) + '...'));

  const slotTopology = kind === 'auth'
    ? [{ node: 'form', block: entry.id, slot: 'content' }, { node: 'hero', block: entry.id, slot: 'aside' }]
    : kind === 'workspace'
      ? [{ node: 'nav', block: 'sidebar', slot: 'nav' }, { node: 'main', block: entry.id, slot: 'content' }]
      : [{ node: 'header', block: entry.id, slot: 'header' }, { node: 'main', block: entry.id, slot: 'content' }, { node: 'footer', block: entry.id, slot: 'footer' }];

  const containerContract = {
    frame: kind === 'workspace' ? 'app-frame' : `${kind}-frame`,
    shellKind: kind,
    gutter: density === 'compact' ? 'px-4 py-3 gap-4' : 'px-4 md:px-6 py-6 gap-6',
    landmarks: kind === 'editorial' || kind === 'marketing'
      ? { header: 1, main: 1, footer: 1, h1: 1 }
      : { main: 1, h1: 1 },
  };

  for (const [goalCap, iaCap, edgeCap, slopCap, compCap, strCap] of [
    [2, 3, 2, 3, 6, 110],
    [1, 2, 1, 2, 4, 80],
    [1, 1, 0, 2, 3, 60],
    [0, 0, 0, 1, 3, 45],
    [0, 0, 0, 1, 2, 35],
  ] as const) {
    const candidate = {
      stage: '1-page-architect' as const,
      matched: true as const,
      recipe: entry.id,
      pageId: entry.id,
      title: entry.title ?? entry.id,
      shellKind: kind,
      ...(entry.saasArchetype ? { saasArchetype: entry.saasArchetype } : {}),
      density,
      containerContract,
      scaffoldHtml,
      slotTopology,
      blueprint: {
        ...(goalCap > 0 ? { primaryGoal: clipList(entry.primary_goal, goalCap, strCap) } : {}),
        ...(iaCap > 0 ? { informationArchitecture: clipList(entry.information_architecture, iaCap, strCap) } : {}),
        ...(edgeCap > 0 ? { statesAndEdgeCases: clipList(entry.states_and_edge_cases, edgeCap, strCap) } : {}),
        ...(slopCap > 0 ? { antiSlopRequirements: clipList(entry.anti_slop_requirements, slopCap, strCap) } : {}),
        suggestedComponents: (entry.suggested_component_ids ?? []).slice(0, compCap),
      },
      nextStep: 'Call basecoat_rules_enforcer and basecoat_creative_director before writing markup.',
    };
    if (responseBytes(candidate) <= MAX_DETAIL_BYTES) {
      return candidate;
    }
  }

  const minimal = {
    stage: '1-page-architect' as const,
    matched: true as const,
    recipe: entry.id,
    pageId: entry.id,
    shellKind: kind,
    ...(entry.saasArchetype ? { saasArchetype: entry.saasArchetype } : {}),
    density,
    scaffoldHtml,
    slotTopology,
    blueprint: {
      antiSlopRequirements: clipList(entry.anti_slop_requirements, 1, 50),
      suggestedComponents: (entry.suggested_component_ids ?? []).slice(0, 3),
    },
    nextStep: 'Call basecoat_rules_enforcer.',
  };
  assertDetailBudget(minimal);
  return minimal;
}

export interface PageArchitectListResult {
  stage: '1-page-architect';
  list: true;
  total: number;
  offset: number;
  limit: number;
  pageIds: string[];
  nextStep: string;
}

export interface PageArchitectResult {
  stage: '1-page-architect';
  matched: boolean;
  recipe: string | null;
  pageId?: string;
  title?: string;
  shellKind?: 'editorial' | 'marketing' | 'auth' | 'workspace';
  saasArchetype?: 'saas-ai-agent' | 'saas-analytics' | 'saas-data-crud' | 'saas-settings-billing' | 'saas-split-inbox' | 'saas-general';
  block?: string;
  label?: string;
  kind?: string;
  role?: string;
  family?: string;
  route?: string;
  density?: 'comfortable' | 'compact';
  containerContract: Record<string, unknown>;
  scaffoldHtml: string;
  rootEmmet?: string;
  emmet?: string;
  slotTopology: Array<Record<string, unknown>>;
  slots?: Array<{ id: string; accepts: string[] }>;
  components?: string[];
  leafComponents?: string[];
  landmarks?: unknown;
  totalNodes?: number;
  blueprint: {
    primaryGoal?: string[];
    informationArchitecture?: string[];
    statesAndEdgeCases?: string[];
    antiSlopRequirements?: string[];
    suggestedComponents: string[];
  };
  availableScaffolds: Array<Record<string, unknown>>;
  blueprintCount?: number;
  blockCount?: number;
  usage?: string;
  nextStep: string;
}

export function runPageArchitect(input: PageArchitectInput & { list: true }): PageArchitectListResult;
export function runPageArchitect(input?: PageArchitectInput): PageArchitectResult;
export function runPageArchitect(input: PageArchitectInput = {}): PageArchitectResult | PageArchitectListResult {
  const result = runPageArchitectImpl(input);
  return result as PageArchitectResult | PageArchitectListResult;
}

function runPageArchitectImpl(input: PageArchitectInput = {}) {
  const registry = getCompiledRegistry();
  const requestedDensity = input.density ?? 'comfortable';
  const effectiveIntent = input.intent ?? input.query;
  const identifier = input.id ?? input.componentId ?? input.name;
  const targetBlock = input.block ?? (!input.recipe && !input.pageId ? identifier : undefined);
  const targetRecipe = input.recipe ?? (input.block || input.pageId ? undefined : identifier);

  const implicitList =
    (input.shellKind !== undefined || input.saasArchetype !== undefined) &&
    !input.pageId &&
    !targetBlock &&
    !targetRecipe &&
    !effectiveIntent;

  if (input.list || implicitList) {
    const allIds = Object.keys(pageBlueprintsCatalog.pages).sort();
    const filter = (effectiveIntent ?? '').trim().toLowerCase().replace(/^pages\//, '');
    const filtered = allIds.filter(id => {
      const entry = pageBlueprintsCatalog.pages[id];
      if (input.shellKind && entry?.shellKind !== input.shellKind) return false;
      if (input.saasArchetype && entry?.saasArchetype !== input.saasArchetype) return false;
      if (!filter) return true;
      return (
        id.includes(filter) ||
        (entry?.title ?? '').toLowerCase().includes(filter) ||
        (entry?.shellKind ?? '').toLowerCase() === filter ||
        (entry?.saasArchetype ?? '').toLowerCase().includes(filter)
      );
    });
    const offset = input.offset ?? 0;
    if (input.limit === undefined || input.limit > 60) {
      const limit = input.limit ?? Math.max(1, filtered.length);
      return {
        stage: '1-page-architect' as const,
        list: true as const,
        total: filtered.length,
        offset,
        limit,
        pageIds: filtered.slice(offset, offset + limit),
        nextStep: 'Call basecoat_page_architect with pageId="<id>" for scaffold and anti-slop requirements.',
      };
    }
    let limit = input.limit;
    while (limit >= 1) {
      const candidate = {
        stage: '1-page-architect' as const,
        list: true as const,
        total: filtered.length,
        offset,
        limit,
        pageIds: filtered.slice(offset, offset + limit),
        nextStep: 'Call basecoat_page_architect with pageId="<id>" for scaffold and anti-slop requirements.',
      };
      if (responseBytes(candidate) <= MAX_DETAIL_BYTES) return candidate;
      limit = Math.floor(limit * 0.7);
    }
    const minList = {
      stage: '1-page-architect' as const,
      list: true as const,
      total: filtered.length,
      offset,
      limit: Math.min(5, input.limit),
      pageIds: filtered.slice(offset, offset + Math.min(5, input.limit)),
      nextStep: 'Pass pageId="<id>" for details.',
    };
    assertDetailBudget(minList);
    return minList;
  }

  if (input.pageId && input.pageId.trim().length > 0) {
    const normalized = input.pageId.trim().toLowerCase().replace(/^pages\//, '');
    const exact = Object.hasOwn(pageBlueprintsCatalog.pages, normalized) ? pageBlueprintsCatalog.pages[normalized] : undefined;
    if (exact) {
      return buildBlueprintResult(exact, requestedDensity);
    }
    const matchedStack = stacksCatalog.stacks.find(s => s.id === normalized || s.id.toLowerCase() === normalized);
    if (matchedStack) {
      const isShell = matchedStack.category === 'shell-stacks' || matchedStack.category === 'shells';
      const callArg = isShell
        ? `{ shellId: "${matchedStack.id}" }`
        : `{ stacks: ["${matchedStack.id}"] }`;
      throw new Error(
        `Unknown pageId "${input.pageId}". "${matchedStack.id}" is a ${isShell ? 'shell' : 'stack'} in basecoat_compose_stack - call basecoat_compose_stack(${callArg}) instead.`,
      );
    }
    const suggestions = suggestIds(normalized, Object.keys(pageBlueprintsCatalog.pages), 3);
    const hint = suggestions.length > 0 ? ` Did you mean "${suggestions[0]}"?` : '';
    throw new Error(`Unknown pageId "${input.pageId}".${hint} Pass list=true to browse all ${pageBlueprintsCatalog.totalPages} page blueprints.`);
  }

  if (targetBlock && targetBlock.trim().length > 0) {
    const exactBlock = safeGetBlock(registry, targetBlock.trim().toLowerCase());
    if (exactBlock) {
      return buildBlockResult(exactBlock, requestedDensity);
    }
    const resolvedBlock = resolveBlockByQuery(registry, targetBlock);
    if (resolvedBlock && !resolvePageBlueprint(targetBlock)) {
      return buildBlockResult(resolvedBlock, requestedDensity);
    }
  }

  // An exact page id beats the fuzzy recipe match; recipe ids and aliases keep their recipe.
  const exactId = (targetRecipe ?? effectiveIntent ?? '').trim().toLowerCase().replace(/^pages\//, '');
  if (Object.hasOwn(pageBlueprintsCatalog.pages, exactId) && !(exactId in RECIPE_ALIASES)
    && !Object.values(registry.recipes).some(r => r.id === exactId)) {
    return buildBlueprintResult(pageBlueprintsCatalog.pages[exactId]!, requestedDensity);
  }

  const matched = resolveRecipe(registry, targetRecipe, effectiveIntent);

  if (!matched) {
    const fallbackQuery = targetRecipe ?? effectiveIntent ?? identifier;
    if (fallbackQuery && fallbackQuery.trim().length > 0) {
      const exactBlock = safeGetBlock(registry, fallbackQuery.trim().toLowerCase());
      if (exactBlock) {
        return buildBlockResult(exactBlock, requestedDensity);
      }
      const blueprint = resolvePageBlueprint(fallbackQuery);
      if (blueprint) {
        return buildBlueprintResult(blueprint, requestedDensity);
      }
      const block = resolveBlockByQuery(registry, fallbackQuery);
      if (block) {
        return buildBlockResult(block, requestedDensity);
      }
    }
    const allRecipes = Object.values(registry.recipes);
    const catalog = allRecipes.map(r => {
      const entry = r.pages.find(p => p.id === r.entryPage) ?? r.pages[0];
      return {
        recipe: r.id,
        label: formatRecipeLabel(r.id),
        kind: r.kind,
        route: entry?.route ?? '/',
        nodeCount: entry ? Object.keys(entry.nodes).length : 0,
      };
    });
    let overview = {
      stage: '1-page-architect' as const,
      matched: false as const,
      recipe: null,
      availableScaffolds: catalog,
      blueprintCount: pageBlueprintsCatalog.totalPages,
      blockCount: Object.keys(registry.blocks).length,
      usage: 'Pass recipe, pageId (or list=true for 211 page blueprints), block, or intent.',
    };
    if (responseBytes(overview) > MAX_DETAIL_BYTES) {
      for (const cap of [12, 10, 8, 7]) {
        overview = {
          ...overview,
          availableScaffolds: catalog.slice(0, cap),
        };
        if (responseBytes(overview) <= MAX_DETAIL_BYTES) break;
      }
    }
    assertDetailBudget(overview);
    return overview;
  }

  const { recipe, label } = matched;
  const page = recipe.pages.find(p => p.id === recipe.entryPage) ?? recipe.pages[0]!;
  const density = input.density ?? (page.decisions.density === 'compact' ? 'compact' : 'comfortable');
  const rootNode = page.nodes[page.root];
  const rootBlock = rootNode ? safeGetBlock(registry, rootNode.block) : undefined;

  const nodes = Object.values(page.nodes).map(node => {
    const block = safeGetBlock(registry, node.block);
    return {
      node: node.id,
      block: block?.id ?? node.block,
      role: block?.role ?? 'region',
      slot: node.parent ? `${node.parent.node}.${node.parent.slot}` : 'root',
      acceptsSlots: block?.slots.map(s => s.id) ?? [],
      components: block?.componentRefs ?? [],
    };
  });

  const leafComponents = [...new Set(nodes.flatMap(n => n.components))].sort();
  const rootEmmet = rootBlock?.fragments[0]?.emmet ?? '';
  const scaffoldHtml = buildSemanticScaffold(
    matched.variant ?? recipe.id,
    density,
    nodes.map(n => n.node),
  );

  const baseResult = {
    stage: '1-page-architect' as const,
    matched: true as const,
    recipe: matched.resultId ?? recipe.id,
    label,
    kind: recipe.kind,
    route: page.route,
    density,
    containerContract: {
      frame: rootBlock?.layout.frameRef ?? 'app-frame',
      gutter: density === 'compact' ? 'px-4 py-3 gap-4' : 'px-6 py-6 gap-6',
      grid: 'grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6',
      landmarks: { main: 1, header: 1, aside: 1, h1: 1 },
    },
    scaffoldHtml,
    rootEmmet: rootEmmet.slice(0, 200),
    slotTopology: nodes,
    leafComponents,
    nextStep: 'Call basecoat_rules_enforcer and basecoat_creative_director before writing markup.',
  };

  if (responseBytes(baseResult) <= MAX_DETAIL_BYTES) {
    return baseResult;
  }

  for (const nodeLimit of [10, 8, 6, 5, 4, 3, 2, 1]) {
    const candidate = {
      stage: '1-page-architect' as const,
      matched: true as const,
      recipe: baseResult.recipe,
      label,
      kind: recipe.kind,
      route: page.route,
      density,
      containerContract: baseResult.containerContract,
      scaffoldHtml,
      rootEmmet: rootEmmet.slice(0, 40),
      slotTopology: nodes.slice(0, nodeLimit).map(n => ({
        node: n.node,
        block: n.block,
        slot: n.slot,
      })),
      totalNodes: nodes.length,
      leafComponents: leafComponents.slice(0, 6),
      nextStep: 'Call basecoat_rules_enforcer.',
    };
    if (responseBytes(candidate) <= MAX_DETAIL_BYTES) {
      return candidate;
    }
  }

  const minimal = {
    stage: '1-page-architect' as const,
    matched: true as const,
    recipe: baseResult.recipe,
    label,
    kind: recipe.kind,
    route: page.route,
    density,
    containerContract: baseResult.containerContract,
    scaffoldHtml,
    rootEmmet: '',
    slotTopology: nodes.slice(0, 1).map(n => ({ node: n.node, block: n.block, slot: n.slot })),
    leafComponents: leafComponents.slice(0, 3),
    nextStep: 'Call basecoat_rules_enforcer.',
  };
  assertDetailBudget(minimal);
  return minimal;
}
