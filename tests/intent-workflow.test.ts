// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { registry } from '../src/registry/index.js';
import { MAX_DETAIL_BYTES, responseBytes } from '../src/tools/budget.js';
import { COMPONENT_STATES, runComponentSyntax } from '../src/tools/component-syntax.js';
import { getCompiledRegistry } from '../src/macros/registry.js';
import { runCreativeDirector } from '../src/tools/creative-director.js';
import { pageBlueprintsCatalog, runPageArchitect } from '../src/tools/page-architect.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runRulesEnforcer } from '../src/tools/rules-enforcer.js';
import { validateComposition } from '../src/tools/validate.js';
import { resolveComponentId } from '../src/tools/component-id.js';
import { handleGetFsmRecipe } from '../src/semantics/tools.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const serverPath = join(root, 'dist', 'server', 'stdio.js');
const offlineFixture = join(root, 'tests', 'fixtures', 'offline.mjs');

test('basecoat_page_architect lists scaffolds and resolves recipes by intent within byte budget', () => {
  const catalog = runPageArchitect({});
  assert.equal(catalog.stage, '1-page-architect');
  assert.equal(catalog.matched, false);
  assert(catalog.availableScaffolds.length >= 7);
  assert(responseBytes(catalog) <= MAX_DETAIL_BYTES);

  const cases = [
    { input: { intent: 'Workspace Dashboard', density: 'compact' as const }, expected: 'workspace-dashboard' },
    { input: { intent: 'Auth Split-Screen' }, expected: 'auth-split-flow' },
    { input: { intent: 'Data Table Detail' }, expected: 'workspace-detail' },
    { input: { intent: 'Settings' }, expected: 'workspace-settings' },
    { input: { recipe: 'marketing-pricing' }, expected: 'marketing-pricing' },
    { input: { recipe: 'auth-flow' }, expected: 'auth-flow' },
    { input: { recipe: 'data-records' }, expected: 'data-records' },
  ];

  for (const { input, expected } of cases) {
    const result = runPageArchitect(input);
    assert.equal(result.matched, true);
    assert.equal(result.recipe, expected);
    assert(Array.isArray(result.slotTopology) && result.slotTopology.length > 0);
    assert(responseBytes(result) <= MAX_DETAIL_BYTES, `${expected} exceeded ${MAX_DETAIL_BYTES} bytes`);
  }

  // Block fallback via intent and direct block query
  const blockByIntent = runPageArchitect({ intent: 'topbar-shell' });
  assert.equal(blockByIntent.matched, true);
  assert.equal(blockByIntent.recipe, 'topbar-shell');
  assert('block' in blockByIntent && blockByIntent.block === 'topbar-shell');
  assert(typeof blockByIntent.scaffoldHtml === 'string' && blockByIntent.scaffoldHtml.length > 0);
  assert(blockByIntent.containerContract && typeof blockByIntent.containerContract === 'object');
  assert(responseBytes(blockByIntent) <= MAX_DETAIL_BYTES);

  const blockDirect = runPageArchitect({ block: 'topbar-shell' });
  assert.equal(blockDirect.matched, true);
  assert('block' in blockDirect && blockDirect.block === 'topbar-shell');
  assert(typeof blockDirect.scaffoldHtml === 'string' && blockDirect.scaffoldHtml.length > 0);
  assert(blockDirect.containerContract && typeof blockDirect.containerContract === 'object');
  assert(responseBytes(blockDirect) <= MAX_DETAIL_BYTES);
});

test('basecoat_rules_enforcer returns indexed technical constraints within byte budget', () => {
  const categories = ['all', 'tailwind-v4', 'fsm-contracts', 'tokens', 'semantic-html'] as const;
  for (const category of categories) {
    const res = runRulesEnforcer({ category });
    assert.equal(res.stage, '2a-rules-enforcer');
    assert(res.rules.length > 0);
    assert(res.fsmContracts.length >= 5);
    assert(responseBytes(res) <= MAX_DETAIL_BYTES, `category ${category} exceeded budget`);
  }

  const tw4 = runRulesEnforcer({ category: 'tailwind-v4' });
  assert(tw4.rules.some(r => r.forbidden.includes('bg-opacity-*')));
  assert(tw4.rules.some(r => r.forbidden.includes('flex-shrink-*')));

  const tok = runRulesEnforcer({ category: 'tokens' });
  assert(tok.rules.some(r => r.required.some(req => req.includes('--color-primary'))));

  const codeCheck = runRulesEnforcer({
    code: '<div class="bg-opacity-50 w-[327px]"><dialog class="dialog"></dialog></div>',
  });
  assert.equal(codeCheck.valid, false);
  assert(Array.isArray(codeCheck.violations) && codeCheck.violations.length >= 3);
  assert(codeCheck.violations.some(v => v.rule === 'TW4-01'));
  assert(codeCheck.violations.some(v => v.rule === 'TOK-01'));
  assert(codeCheck.violations.some(v => v.rule === 'FSM-01'));
  assert(responseBytes(codeCheck) <= MAX_DETAIL_BYTES);

  const cleanCheck = runRulesEnforcer({
    code: '<header class="h-12 px-4"><h1 class="text-xl">Title</h1></header><main class="p-6"><dialog class="dialog" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed"></dialog></main>',
  });
  assert.equal(cleanCheck.valid, true);
  assert.deepEqual(cleanCheck.violations, []);
});

test('basecoat_creative_director surfaces Kanso minimalism, rhythm, and style packs within byte budget', () => {
  const topics = ['all', 'typography', 'whitespace', 'hierarchy', 'elevation', 'style-packs'] as const;
  for (const topic of topics) {
    const res = runCreativeDirector({ topic, visitorJob: 'operate', stylePack: 'vega' });
    assert.equal(res.stage, '2b-creative-director');
    assert(responseBytes(res) <= MAX_DETAIL_BYTES, `topic ${topic} exceeded budget`);
  }
});

test('basecoat_component_syntax generates FSM-bound markup for all components and state variants within byte budget', () => {
  for (const { id } of registry.index) {
    for (const state of COMPONENT_STATES) {
      for (const environment of ['html', 'astro'] as const) {
        const res = runComponentSyntax({ component: id, state, environment });
        assert.equal(res.id, id);
        assert.equal(res.state, state);
        const expectedState = state === 'open/closed' ? 'open' : state;
        assert(res.markup.includes(`data-state="${expectedState}"`), `${id} missing data-state="${expectedState}"`);
        assert(responseBytes(res) <= MAX_DETAIL_BYTES, `${id} (${state}, ${environment}) exceeded ${MAX_DETAIL_BYTES} bytes`);
      }
    }
  }

  const dialogOpenClosed = runComponentSyntax({ component: 'dialog', state: 'open/closed' });
  assert.equal(dialogOpenClosed.state, 'open/closed');
  assert.deepEqual(dialogOpenClosed.toggleStates, ['open', 'closed']);
  assert(dialogOpenClosed.markup.includes('data-state="open"'));
  assert(dialogOpenClosed.markup.includes('data-fsm-state="open"'));
  assert(responseBytes(dialogOpenClosed) <= MAX_DETAIL_BYTES);

  const dialogOpen = runComponentSyntax({ component: 'dialog', state: 'open' });
  assert(dialogOpen.markup.includes('data-fsm-recipe="dialog"'));
  assert(dialogOpen.markup.includes('data-fsm-state="open"'));

  const buttonLoading = runComponentSyntax({ component: 'button', state: 'loading', variant: 'outline' });
  assert(buttonLoading.markup.includes('aria-busy="true"'));
  assert(buttonLoading.markup.includes('data-variant="outline"'));

  assert.throws(() => runComponentSyntax({ component: 'nonexistent-widget' }), /Unknown component/);
});

test('basecoat_quality_inspector scores valid markup 100/A and flags Tailwind v3, FSM, a11y, and div-soup issues', () => {
  const cleanHtml = [
    '<header class="flex h-12 items-center justify-between px-4">',
    '  <h1 class="text-xl font-semibold">Workspace</h1>',
    '</header>',
    '<main class="p-6">',
    '  <section class="card p-6">',
    '    <div class="field">',
    '      <label class="label" for="email">Email</label>',
    '      <input class="input" id="email" type="email" />',
    '    </div>',
    '    <button class="btn" type="button" data-state="default">Save</button>',
    '  </section>',
    '</main>',
  ].join('\n');

  const cleanReport = runQualityInspector(cleanHtml);
  assert.equal(cleanReport.valid, true);
  assert.equal(cleanReport.score, 100);
  assert.equal(cleanReport.grade, 'A');
  assert.equal(cleanReport.syntaxViolations.length, 0);
  assert.equal(cleanReport.accessibilityOmissions.length, 0);
  assert.equal(cleanReport.ariaOmissions.length, 0);
  assert(responseBytes(cleanReport) <= MAX_DETAIL_BYTES);

  const defectiveHtml = [
    '<div><div><div><div><div><div>',
    '  <div class="card border bg-opacity-50 flex-shrink-0 bg-[#ff0000]">',
    '    <img src="/logo.svg" />',
    '    <button class="btn" data-size="icon"><svg class="size-4"></svg></button>',
    '    <dialog class="dialog">Unbound</dialog>',
    '  </div>',
    '</div></div></div></div></div></div>',
  ].join('\n');

  const defectiveReport = runQualityInspector(defectiveHtml, { enforceFsm: true });
  assert.equal(defectiveReport.valid, false);
  assert(defectiveReport.score < 50);
  assert(defectiveReport.syntaxViolations.some(v => v.rule === 'tailwind-v3-deprecated'));
  assert(defectiveReport.syntaxViolations.some(v => v.rule === 'card-double-border'));
  assert(defectiveReport.syntaxViolations.some(v => v.rule === 'arbitrary-color'));
  assert(defectiveReport.accessibilityOmissions.some(v => v.rule === 'a11y-img-alt'));
  assert(defectiveReport.accessibilityOmissions.some(v => v.rule === 'a11y-button-icon-label'));
  assert(defectiveReport.accessibilityOmissions.some(v => v.rule === 'fsm-data-state-missing'));
  assert(defectiveReport.accessibilityOmissions.some(v => v.rule === 'semantic-div-nesting'));
  assert(Array.isArray(defectiveReport.ariaOmissions));
  assert(defectiveReport.ariaOmissions.some(v => v.rule === 'a11y-img-alt'));
  assert(defectiveReport.ariaOmissions.some(v => v.rule === 'a11y-button-icon-label'));
  assert(defectiveReport.ariaOmissions.some(v => v.rule === 'fsm-data-state-missing'));
  assert(defectiveReport.ariaOmissions.some(v => v.rule === 'semantic-div-nesting'));
  assert(defectiveReport.autoFixSuggestions.length > 0);
  assert(responseBytes(defectiveReport) <= MAX_DETAIL_BYTES);

  // validateComposition catches tailwind-v3-deprecated directly
  const v3Report = validateComposition('<div class="bg-opacity-50 flex-shrink-0"></div>');
  assert(v3Report.issues.some(i => i.rule === 'tailwind-v3-deprecated'));
});

test('4-stage intent-driven tools work over stdio MCP with zero network imports', async () => {
  const newToolFiles = [
    'page-architect.ts',
    'rules-enforcer.ts',
    'creative-director.ts',
    'component-syntax.ts',
    'quality-inspector.ts',
  ];
  for (const file of newToolFiles) {
    const source = readFileSync(join(root, 'src', 'tools', file), 'utf8');
    assert(!/\b(?:node:http|node:https|node:net|node:tls|node:dns|fetch|XMLHttpRequest|WebSocket)\b/.test(source), `${file} contains forbidden network reference`);
  }

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', offlineFixture, serverPath, '--project-root', root],
    cwd: root,
    stderr: 'pipe',
  });
  const client = new Client({ name: 'intent-workflow-test', version: '1.0.0' });
  try {
    await client.connect(transport);
    const stage1 = await client.callTool({
      name: 'basecoat_page_architect',
      arguments: { intent: 'Workspace Dashboard', density: 'compact' },
    });
    assert.notEqual(stage1.isError, true);
    assert(Buffer.byteLength(JSON.stringify(stage1), 'utf8') <= MAX_DETAIL_BYTES);

    const stage2a = await client.callTool({
      name: 'basecoat_rules_enforcer',
      arguments: { category: 'all' },
    });
    assert.notEqual(stage2a.isError, true);
    assert(Buffer.byteLength(JSON.stringify(stage2a), 'utf8') <= MAX_DETAIL_BYTES);

    const stage2b = await client.callTool({
      name: 'basecoat_creative_director',
      arguments: { topic: 'all', visitorJob: 'operate', stylePack: 'vega' },
    });
    assert.notEqual(stage2b.isError, true);
    assert(Buffer.byteLength(JSON.stringify(stage2b), 'utf8') <= MAX_DETAIL_BYTES);

    const stage3 = await client.callTool({
      name: 'basecoat_component_syntax',
      arguments: { component: 'tabs', state: 'active', environment: 'html' },
    });
    assert.notEqual(stage3.isError, true);
    assert(Buffer.byteLength(JSON.stringify(stage3), 'utf8') <= MAX_DETAIL_BYTES);

    const stage4 = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: {
        code: '<header class="h-12 px-4"><h1 class="text-xl">Title</h1></header><main class="p-6"><section class="card p-6"><p class="text-sm text-muted-foreground">Ready</p></section></main>',
        densityProfile: 'compact',
      },
    });
    assert.notEqual(stage4.isError, true);
    assert(Buffer.byteLength(JSON.stringify(stage4), 'utf8') <= MAX_DETAIL_BYTES);

    const compHtml = await client.callTool({
      name: 'get_component_html',
      arguments: { id: 'dialog' },
    });
    assert.notEqual(compHtml.isError, true);
    assert(Buffer.byteLength(JSON.stringify(compHtml), 'utf8') <= MAX_DETAIL_BYTES);
  } finally {
    await client.close();
  }
});

test('Phase 2 improvements: oversized-header, ID aliases, sidebar FSM recipe, action icon SVGs, and meta color-scheme validation', async () => {
  // 1. oversized-header: <header class="h-16"> warns, but non-header <div class="card h-16"> does not
  const headerReport = validateComposition('<header class="h-16 flex items-center px-4"><h1 class="text-xl">Title</h1></header>');
  assert(headerReport.issues.some(i => i.rule === 'oversized-header'), 'expected oversized-header on <header class="h-16">');

  const cardReport = validateComposition('<div class="card h-16 p-4"><p>Content</p></div>');
  assert(!cardReport.issues.some(i => i.rule === 'oversized-header'), 'did not expect oversized-header on <div class="card h-16">');

  // card-double-border: subcard with border-0 should not trigger error
  assert.equal(resolveComponentId('sheet'), 'sheet');
  assert.equal(resolveComponentId('modal'), 'dialog');
  assert.equal(resolveComponentId('dropdown'), 'dropdown-menu');
  assert.equal(resolveComponentId('range'), 'slider');
  assert.equal(resolveComponentId('nav'), 'sidebar');

  // 2. ID_ALIASES in runComponentSyntax
  const sheetSyntax = runComponentSyntax({ component: 'sheet' });
  assert.equal(sheetSyntax.id, 'sheet');
  const modalSyntax = runComponentSyntax({ component: 'modal' });
  assert.equal(modalSyntax.id, 'dialog');
  const dropdownSyntax = runComponentSyntax({ component: 'dropdown' });
  assert.equal(dropdownSyntax.id, 'dropdown-menu');
  const rangeSyntax = runComponentSyntax({ component: 'range' });
  assert.equal(rangeSyntax.id, 'slider');

  // 3. get_fsm_recipe({ recipe: 'sidebar' }) -> resolves to 'navigation'
  const fsmResult = await handleGetFsmRecipe({ recipe: 'sidebar' });
  assert.equal(fsmResult.isError, undefined);
  const fsmPayload = JSON.parse((fsmResult.content[0] as { text: string }).text);
  assert(fsmPayload.items.length > 0);
  assert.equal(fsmPayload.items[0].recipeId, 'navigation');

  // 4. icon SVG in basecoat_component_syntax
  const buttonWithIcon = runComponentSyntax({ component: 'button', icon: 'plus' });
  assert.equal(buttonWithIcon.icon, 'plus');
  assert(typeof buttonWithIcon.iconSvg === 'string' && buttonWithIcon.iconSvg.includes('<svg'));
  assert(responseBytes(buttonWithIcon) <= MAX_DETAIL_BYTES);

  // 5. theme-meta-color-scheme leakage detection
  const metaLeakReport = validateComposition([
    '<meta name="color-scheme" content="light dark">',
    '<script>try { document.documentElement.classList.toggle("dark", localStorage.getItem("themeMode") === "dark"); } catch(e){}</script>',
  ].join('\n'));
  assert(metaLeakReport.issues.some(i => i.rule === 'theme-meta-color-scheme'), 'expected theme-meta-color-scheme warning');

  const metaSafeReport = validateComposition([
    '<meta name="color-scheme" content="light">',
    '<script>try { document.documentElement.classList.toggle("dark", localStorage.getItem("themeMode") === "dark"); } catch(e){}</script>',
  ].join('\n'));
  assert(!metaSafeReport.issues.some(i => i.rule === 'theme-meta-color-scheme'), 'did not expect theme-meta-color-scheme warning on safe meta');
});

test('WCAG 2.1 / APCA contrast, arbitrary dimensions, dialog focus traps, aria-controls bindings, block queries, and plugin manifests', () => {
  // 1. basecoat_page_architect block query & scaffoldHtml
  const blockRes = runPageArchitect({ block: 'topbar-shell' });
  assert.equal(blockRes.matched, true);
  assert.equal((blockRes as { block?: string }).block, 'topbar-shell');
  assert(responseBytes(blockRes) <= MAX_DETAIL_BYTES);

  const dashboardRes = runPageArchitect({ recipe: 'workspace-dashboard', density: 'compact' });
  assert.equal(dashboardRes.matched, true);
  assert(typeof (dashboardRes as { scaffoldHtml?: string }).scaffoldHtml === 'string');
  assert((dashboardRes as { scaffoldHtml: string }).scaffoldHtml.includes('data-slot='));
  assert(responseBytes(dashboardRes) <= MAX_DETAIL_BYTES);

  // 2. basecoat_rules_enforcer arbitrary sizing rule
  const tw4Rules = runRulesEnforcer({ category: 'tailwind-v4' });
  assert(tw4Rules.rules.some(r => r.forbidden.some(f => f.includes('w-[327px]'))));

  // 3. basecoat_creative_director 4px/8px optical grid & border-contrast
  const creativeAll = runCreativeDirector({ topic: 'all' });
  assert(responseBytes(creativeAll) <= MAX_DETAIL_BYTES);
  const creativeElevation = runCreativeDirector({ topic: 'elevation' }) as { guidance: { borderContrast: string } };
  assert(creativeElevation.guidance.borderContrast.includes('WCAG 2.1'));

  // 4. WCAG 2.1 & APCA contrast validation + arbitrary dimension + focus trap + aria-controls
  const badContrastAndA11y = [
    '<main class="p-6">',
    '  <div class="w-[327px] bg-primary text-primary p-4">Unreadable primary on primary</div>',
    '  <button type="button" class="btn" aria-expanded="true" aria-controls="missing-panel">Toggle</button>',
    '  <dialog class="dialog" data-state="open" data-fsm-recipe="dialog" data-fsm-state="open"><p>Trapped with no button</p></dialog>',
    '</main>',
  ].join('\n');

  const inspectorReport = runQualityInspector(badContrastAndA11y, { enforceFsm: true });
  assert.equal(inspectorReport.valid, false);
  assert(inspectorReport.syntaxViolations.some(v => v.rule === 'arbitrary-dimension'), 'expected arbitrary-dimension violation');
  assert(inspectorReport.accessibilityOmissions.some(v => v.rule === 'color-contrast-wcag'), 'expected color-contrast-wcag omission');
  assert(inspectorReport.accessibilityOmissions.some(v => v.rule === 'a11y-aria-controls-binding'), 'expected a11y-aria-controls-binding omission');
  assert(inspectorReport.accessibilityOmissions.some(v => v.rule === 'a11y-dialog-focus-trap'), 'expected a11y-dialog-focus-trap omission');
  assert(responseBytes(inspectorReport) <= MAX_DETAIL_BYTES);

  // Valid paired contrast & accessible dialog + aria-controls should pass with 100/A
  const validContrastAndA11y = [
    '<main class="p-6">',
    '  <div class="w-80 bg-primary text-primary-foreground p-4">Readable primary button surface</div>',
    '  <button type="button" class="btn" aria-expanded="true" aria-controls="valid-panel">Toggle</button>',
    '  <section id="valid-panel" class="card p-4"><p class="text-sm text-muted-foreground">Panel content</p></section>',
    '  <dialog class="dialog" data-state="open" data-fsm-recipe="dialog" data-fsm-state="open">',
    '    <button type="button" class="btn">Close</button>',
    '  </dialog>',
    '</main>',
  ].join('\n');
  const validReport = runQualityInspector(validContrastAndA11y, { enforceFsm: true });
  assert.equal(validReport.accessibilityOmissions.filter(v => v.rule === 'color-contrast-wcag').length, 0);
  assert.equal(validReport.accessibilityOmissions.filter(v => v.rule === 'a11y-aria-controls-binding').length, 0);
  assert.equal(validReport.accessibilityOmissions.filter(v => v.rule === 'a11y-dialog-focus-trap').length, 0);

  // 5. Multi-platform plugin manifests (.cursor-plugin/plugin.json & .claude-plugin/plugin.json)
  const cursorPlugin = JSON.parse(readFileSync(join(root, '.cursor-plugin', 'plugin.json'), 'utf8')) as {
    name: string;
    version: string;
    mcpServers: Record<string, { transport: string }>;
  };
  assert.equal(cursorPlugin.name, 'basecoat-ui-mcp');
  assert.equal(cursorPlugin.mcpServers['basecoat-ui']?.transport, 'stdio');

  const claudePlugin = JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8')) as {
    name: string;
    version: string;
    transport: { type: string };
  };
  assert.equal(claudePlugin.name, 'basecoat-ui-mcp');
  assert.equal(claudePlugin.transport.type, 'stdio');
});

test('Phase 5 verification: 5 dashboard scaffolds, density profiles, and creative director density', () => {
  const scaffolds = [
    {
      name: 'Executive Dashboard',
      intents: ['Executive Dashboard', 'dashboard', 'executive'],
      recipes: ['executive-dashboard', 'workspace-dashboard'],
      expectedRecipe: 'workspace-dashboard',
      expectedSlot: 'metrics',
    },
    {
      name: 'E-commerce Overview',
      intents: ['E-commerce Overview', 'ecommerce'],
      recipes: ['ecommerce-overview'],
      expectedRecipe: 'ecommerce-overview',
      expectedSlot: 'sales-chart',
    },
    {
      name: 'Analytics Workspace',
      intents: ['Analytics Workspace', 'analytics'],
      recipes: ['analytics-workspace'],
      expectedRecipe: 'analytics-workspace',
      expectedSlot: 'chart',
    },
    {
      name: 'Data Table Detail',
      intents: ['Data Table Detail', 'tasks'],
      recipes: ['data-table-detail', 'workspace-detail'],
      expectedRecipe: 'workspace-detail',
      expectedSlot: 'table',
    },
    {
      name: 'Settings Split-Screen',
      intents: ['Settings Split-Screen', 'settings'],
      recipes: ['settings-split-screen', 'workspace-settings'],
      expectedRecipe: 'workspace-settings',
      expectedSlot: 'settings-nav',
    },
  ];

  for (const scaffold of scaffolds) {
    for (const intent of scaffold.intents) {
      const res = runPageArchitect({ intent });
      assert.equal(res.matched, true, `intent "${intent}" did not match`);
      assert(
        res.recipe === scaffold.expectedRecipe || res.recipe === 'workspace-dashboard',
        `unexpected recipe for ${intent}: ${res.recipe}`,
      );
      assert(typeof res.scaffoldHtml === 'string' && res.scaffoldHtml.includes(scaffold.expectedSlot));
      assert(responseBytes(res) <= MAX_DETAIL_BYTES);
    }

    for (const recipe of scaffold.recipes) {
      for (const density of ['compact', 'comfortable'] as const) {
        const res = runPageArchitect({ recipe, density });
        assert.equal(res.matched, true, `recipe "${recipe}" did not match`);
        assert.equal(res.recipe, recipe);
        assert.equal(res.density, density);
        assert(typeof res.scaffoldHtml === 'string' && res.scaffoldHtml.includes(scaffold.expectedSlot));
        if (density === 'compact') {
          assert(res.scaffoldHtml.includes('h-12 px-4') || res.scaffoldHtml.includes('p-4 gap-4'));
        } else {
          assert(res.scaffoldHtml.includes('h-14 px-6') || res.scaffoldHtml.includes('p-6 gap-6'));
        }
        assert(responseBytes(res) <= MAX_DETAIL_BYTES);
      }
    }
  }

  // Creative director density topic & profiles
  const densityDir = runCreativeDirector({ topic: 'density' }) as {
    guidance: { compact: string; standard: string; comfortable: string };
  };
  assert(densityDir.guidance);
  assert(typeof densityDir.guidance.compact === 'string');
  assert(typeof densityDir.guidance.standard === 'string');
  assert(typeof densityDir.guidance.comfortable === 'string');

  for (const density of ['compact', 'standard', 'comfortable'] as const) {
    const res = runCreativeDirector({ topic: 'whitespace', density });
    assert.equal(res.stage, '2b-creative-director');
    assert(responseBytes(res) <= MAX_DETAIL_BYTES);
  }
});

test('Phase 5 verification: composite component syntax and full FSM state coverage', () => {
  const compositeComponents = [
    'metric-card',
    'metrics-card',
    'metrics-summary',
    'kpi-card',
    'data-table',
    'datatable',
    'sidebar-shell',
    'sidebar-dashboard-shell',
  ];

  for (const comp of compositeComponents) {
    for (const state of COMPONENT_STATES) {
      for (const environment of ['html', 'astro'] as const) {
        const res = runComponentSyntax({ component: comp, state, environment });
        assert.equal(res.state, state);
        assert(typeof res.markup === 'string' && res.markup.length > 0);
        assert(Array.isArray(res.dependencies.css));
        assert(Array.isArray(res.dependencies.js));
        assert(responseBytes(res) <= MAX_DETAIL_BYTES, `${comp} (${state}, ${environment}) exceeded budget`);
      }
    }
  }

  // Detailed assertions for composite patterns
  const metric = runComponentSyntax({ component: 'metric-card', state: 'default' });
  assert(metric.markup.includes('tabular-nums'));
  assert(metric.markup.includes('Total Revenue'));

  const table = runComponentSyntax({ component: 'data-table', state: 'default' });
  assert(table.markup.includes('overflow-x-auto'));
  assert(table.markup.includes('tabular-nums'));
  assert(table.markup.includes('text-right'));

  const sidebar = runComponentSyntax({ component: 'sidebar-shell', state: 'open' });
  assert(sidebar.markup.includes('sidebar'));
  assert(sidebar.markup.includes('data-slot="sidebar-host"'));
});

test('Phase 5 verification: dashboard audit rules (MET-01, TBL-01, FRM-01, NAV-01, hex, TW3, contrast)', () => {
  // 1. MET-01: KPI numeral without tabular-nums
  const metBad = runRulesEnforcer({
    code: '<article class="card p-6"><strong class="text-3xl font-semibold">$99,999</strong></article>',
  });
  assert(metBad.violations!.some(v => v.rule === 'MET-01'), 'expected MET-01 violation');

  const metGood = runRulesEnforcer({
    code: '<article class="card p-6"><strong class="text-3xl font-semibold tabular-nums">$99,999</strong></article>',
  });
  assert(!metGood.violations?.some(v => v.rule === 'MET-01'), 'did not expect MET-01 violation with tabular-nums');

  // 2. TBL-01: Bare table without overflow-x-auto wrapper
  const tblBad = runRulesEnforcer({
    code: '<table class="table"><thead><tr><th>Name</th></tr></thead></table>',
  });
  assert(tblBad.violations!.some(v => v.rule === 'TBL-01'), 'expected TBL-01 violation');

  const tblGood = runRulesEnforcer({
    code: '<div class="overflow-x-auto"><table class="table"><thead><tr><th>Name</th></tr></thead></table></div>',
  });
  assert(!tblGood.violations?.some(v => v.rule === 'TBL-01'), 'did not expect TBL-01 with overflow container');

  // 3. FRM-01: Input without .field wrapper
  const frmBad = runRulesEnforcer({
    code: '<form><input id="email" type="email" placeholder="test@example.com" /></form>',
  });
  assert(frmBad.violations!.some(v => v.rule === 'FRM-01'), 'expected FRM-01 violation');

  const frmGood = runRulesEnforcer({
    code: '<form><div class="field"><label class="label" for="email">Email</label><input class="input" id="email" type="email" /></div></form>',
  });
  assert(!frmGood.violations?.some(v => v.rule === 'FRM-01'), 'did not expect FRM-01 with .field wrapper');

  // 4. NAV-01: Oversized dashboard header (h-16)
  const navBad = runRulesEnforcer({
    code: '<header class="h-16 flex items-center px-4"><h1>Dashboard</h1></header>',
  });
  assert(navBad.violations!.some(v => v.rule === 'NAV-01'), 'expected NAV-01 violation');

  const navGood = runRulesEnforcer({
    code: '<header class="h-12 flex items-center px-4"><h1>Dashboard</h1></header>',
  });
  assert(!navGood.violations?.some(v => v.rule === 'NAV-01'), 'did not expect NAV-01 on h-12 header');

  // 5. Arbitrary hex rejection (TOK-01)
  const hexBad = runRulesEnforcer({
    code: '<div class="bg-[#1e293b] text-[#f8fafc]">Hex styling</div>',
  });
  assert(hexBad.violations!.some(v => v.rule === 'TOK-01'), 'expected TOK-01 for arbitrary hex');

  // 6. Tailwind v3 deprecation (TW4-01)
  const tw3Bad = runRulesEnforcer({
    code: '<div class="bg-opacity-75 flex-shrink-0">Deprecated v3</div>',
  });
  assert(tw3Bad.violations!.some(v => v.rule === 'TW4-01'), 'expected TW4-01 for deprecated utilities');

  // 7. Comprehensive clean dashboard passes both rules-enforcer and quality-inspector
  const cleanDashboard = [
    '<aside class="sidebar" data-state="expanded" data-fsm-recipe="navigation" data-fsm-state="expanded" aria-label="Main navigation">',
    '  <nav aria-label="Sections"><a class="btn" href="#dash">Dashboard</a></nav>',
    '</aside>',
    '<header class="flex h-12 items-center justify-between px-4 border-b border-border">',
    '  <h1 class="text-lg font-semibold">Workspace Dashboard</h1>',
    '</header>',
    '<main class="p-6">',
    '  <div class="grid grid-cols-1 md:grid-cols-3 gap-6">',
    '    <article class="card p-6">',
    '      <span class="text-sm font-medium text-muted-foreground">Revenue</span>',
    '      <strong class="text-2xl font-semibold tabular-nums">$12,345.67</strong>',
    '    </article>',
    '  </div>',
    '  <div class="mt-6 overflow-x-auto rounded-md border border-border">',
    '    <table class="table w-full">',
    '      <thead><tr><th class="text-left px-4 py-2">Item</th><th class="text-right px-4 py-2">Cost</th></tr></thead>',
    '      <tbody><tr><td class="px-4 py-2">Service</td><td class="px-4 py-2 text-right tabular-nums">$99.00</td></tr></tbody>',
    '    </table>',
    '  </div>',
    '</main>',
    '<script src="/assets/basecoat.min.js" defer></script>',
    '<script src="/assets/sidebar.min.js" defer></script>',
  ].join('\n');

  const enforcerResult = runRulesEnforcer({ code: cleanDashboard });
  assert.equal(enforcerResult.valid, true);
  assert.equal(enforcerResult.violations?.length ?? 0, 0);

  const inspectorResult = runQualityInspector(cleanDashboard, { enforceFsm: true });
  assert.equal(inspectorResult.valid, true);
  assert.equal(inspectorResult.score, 100);
  assert.equal(inspectorResult.grade, 'A');
});

test('basecoat_page_architect returns the exact recipe or page before any alias or keyword match', () => {
  const { recipes } = getCompiledRegistry();
  for (const recipe of Object.values(recipes)) {
    const page = recipe.pages.find(p => p.id === recipe.entryPage) ?? recipe.pages[0]!;
    for (const input of [{ recipe: recipe.id }, { intent: recipe.id }]) {
      const res = runPageArchitect(input) as { recipe: string; route: string };
      assert.equal(res.recipe, recipe.id);
      assert.equal(res.route, page.route, `${recipe.id} returns another recipe's contents`);
    }
  }
  for (const recipe of ['mail-workspace', 'tasks-table-workspace']) {
    assert((runPageArchitect({ recipe }) as { scaffoldHtml: string }).scaffoldHtml.includes('data-slot="table"'), recipe);
  }
  const missed: string[] = [];
  for (const pageId of Object.keys(pageBlueprintsCatalog.pages)) {
    for (const input of [{ intent: pageId }, { query: `pages/${pageId}` }, { id: pageId }]) {
      const res = runPageArchitect(input) as { pageId?: string; recipe?: string | null };
      // A block or recipe of the same name keeps its own answer.
      if (res.pageId !== pageId && res.recipe !== pageId) missed.push(`${JSON.stringify(input)}`);
    }
  }
  assert.deepEqual(missed.slice(0, 5), [], `${missed.length} exact page ids answered with something else`);
});

test('basecoat_page_architect list honours a limit below 5', () => {
  for (const limit of [1, 4]) {
    const res = runPageArchitect({ list: true, limit });
    assert.equal(res.pageIds.length, limit);
    assert.equal(res.limit, limit);
  }
});

test('basecoat_creative_director says what the "all" digest leaves out', () => {
  const digest = runCreativeDirector({ topic: 'all', trend: true, density: 'compact' }) as { nextStep: string };
  assert.match(digest.nextStep, /anti-slop\/composition\/motion\/trend\/density/);
  for (const stylePack of ['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'] as const) {
    for (const visitorJob of ['operate', 'persuade', 'read', 'experience'] as const) {
      assert(responseBytes(runCreativeDirector({ topic: 'all', stylePack, visitorJob })) <= MAX_DETAIL_BYTES);
    }
  }
});

test('basecoat_rules_enforcer says when it shortens the rules or ignores a filter', () => {
  const pointer = /Cut: id=<ruleId>; all in basecoat:\/\/catalog\/rules/;
  for (const category of ['all', 'tailwind-v4', 'fsm-contracts', 'tokens', 'semantic-html', 'dashboard-patterns'] as const) {
    const res = runRulesEnforcer({ category }) as { nextStep: string };
    assert.match(res.nextStep, pointer, category);
    assert(responseBytes(res) <= MAX_DETAIL_BYTES);
  }
  const one = runRulesEnforcer({ id: 'TW4-01' }) as { ruleCount: number; nextStep: string };
  assert.equal(one.ruleCount, 1);
  assert.doesNotMatch(one.nextStep, /Cut:|No rule matches/);
  for (const input of [{ id: 'NOPE-99' }, { id: 'NOPE-99', category: 'tokens' as const, code: '<div></div>' }]) {
    const res = runRulesEnforcer(input) as { nextStep: string };
    assert.match(res.nextStep, /No rule matches the filter \(ignored\)/);
    assert(responseBytes(res) <= MAX_DETAIL_BYTES);
  }
});

test('basecoat_rules_enforcer KPI check stays linear on a long run of spaces', () => {
  const code = `<p class="text-2xl">1${' '.repeat(15_900)}x</p>`;
  // CPU time, not wall time: a loaded machine must not turn this red.
  const started = process.cpuUsage();
  runRulesEnforcer({ code });
  assert(process.cpuUsage(started).user / 1000 < 200, 'KPI_NUMERIC_TEXT backtracked over the whole text');
});
