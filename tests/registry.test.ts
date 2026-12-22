import assert from 'node:assert/strict';
import test from 'node:test';
import { registry, metadata } from '../src/registry/index.js';
import { registrySchema } from '../src/registry/schema.js';
import { searchComponents } from '../src/tools/search.js';
import { getComponentDetails } from '../src/tools/details.js';
import { resolveComponentId } from '../src/tools/component-id.js';
import { COMPONENT_SIZES, COMPONENT_STATES, componentSyntaxInputShape, runComponentSyntax } from '../src/tools/component-syntax.js';
import { responseBytes, assertDetailBudget } from '../src/tools/budget.js';
import { validateComposition } from '../src/tools/validate.js';

const NEW_145_COMPONENTS = [
  'attachment',
  'bubble',
  'code-block',
  'direction',
  'marker',
  'message',
  'message-scroller',
  'questionnaire',
  'trace',
] as const;

const MCP_ONLY_IDS = [
  'field-group',
  'form',
  'segmented-toggle',
  'sonner',
  'svg-area-chart',
] as const;

test('registry links metadata and details, preserves upstream provenance', () => {
  assert.equal(registry.upstream.version, '1.4.5');
  assert.equal(registry.upstream.revision, '21df3387d96586bbc63d4329f619ad44ce6f3489');
  assert(registry.upstream.components.length >= 5);
  for (const item of metadata) assert(!('markup_template' in item));
  const broken = structuredClone(registry);
  delete broken.details.button;
  assert.equal(registrySchema.safeParse(broken).success, false);
  const duplicate = structuredClone(registry);
  duplicate.index.push(duplicate.index[0]!);
  assert.equal(registrySchema.safeParse(duplicate).success, false);
});

test('registry preserves the exact curated and discovered component boundary for Basecoat 1.4.5', () => {
  const curatedIds = new Set(registry.index.map(component => component.id));
  const discoveredIds = new Set(registry.upstream.components.map(component => component.id));
  assert.equal(registry.index.length, 71);
  assert.equal(Object.keys(registry.details).length, 71);
  assert.equal(registry.upstream.components.length, 66);
  for (const id of ['pagination', 'spinner', 'sheet', 'carousel', 'aspect-ratio', 'calendar', ...NEW_145_COMPONENTS]) {
    assert.equal(curatedIds.has(id), true);
    assert.equal(Object.hasOwn(registry.details, id), true);
    assert.equal(discoveredIds.has(id), true);
  }
  for (const id of MCP_ONLY_IDS) {
    assert.equal(curatedIds.has(id), true);
    assert.equal(discoveredIds.has(id), false);
  }
  assert.deepEqual(registry.details.slider?.dependencies.js, [
    'basecoat-css/basecoat',
    'basecoat-css/range',
  ]);
  assert.deepEqual(registry.details.sheet?.dependencies.js, [
    'basecoat-css/basecoat',
    'basecoat-css/drawer',
  ]);
  assert.deepEqual(registry.details['code-block']?.dependencies.js, [
    'basecoat-css/basecoat',
    'basecoat-css/code-block',
  ]);
  assert.deepEqual(registry.details.carousel?.dependencies.js, [
    'basecoat-css/basecoat',
    'basecoat-css/carousel',
  ]);
});

test('search uses intent synonyms, stable ties, unknown queries and metadata only', () => {
  assert.equal(searchComponents({ intent: 'destructive confirmation', query: '' })[0]?.id, 'dialog');
  assert.equal(searchComponents({ intent: '', query: 'modal' })[0]?.id, 'dialog');
  assert.equal(searchComponents({ intent: '', query: 'email' })[0]?.id, 'input');
  assert.deepEqual(searchComponents({ intent: '', query: '' }), []);
  assert.deepEqual(searchComponents({ intent: '', query: '?!' }), []);
  assert.deepEqual(searchComponents({ intent: '', query: 'forms' }).map(item => item.id), ['button', 'button-group', 'checkbox', 'combobox', 'field', 'input', 'input-group', 'label']);
  assert.deepEqual(searchComponents({ intent: '', query: 'unmatchedxyz' }), []);
  assert.deepEqual(searchComponents({ intent: '', query: 'MODAL' }), searchComponents({ intent: '', query: 'modal' }));
  for (const item of searchComponents({ intent: '', query: 'forms' })) assert.deepEqual(Object.keys(item), ['id', 'name', 'intent']);
});

test('search matches curated intents and Basecoat 1.4.5 synonyms without unrelated fallbacks', () => {
  for (const [query, id] of [['dropdown', 'dropdown-menu'], ['empty state', 'empty']] as const) {
    assert.deepEqual(searchComponents({ intent: '', query }).map(item => item.id), [id]);
    assert.deepEqual(searchComponents({ intent: query, query: '' }).map(item => item.id), [id]);
  }
  assert.equal(searchComponents({ intent: '', query: 'compact status' })[0]?.id, 'badge');
  assert.equal(searchComponents({ intent: 'compact status', query: '' })[0]?.id, 'badge');
  assert.equal(searchComponents({ intent: '', query: 'switch' })[0]?.id, 'switch');
  assert.equal(searchComponents({ intent: '', query: 'theme-toggle' })[0]?.id, 'theme-switcher');
  assert.equal(searchComponents({ intent: '', query: 'sheet' })[0]?.id, 'sheet');
  assert.equal(searchComponents({ intent: '', query: 'agent-trace' })[0]?.id, 'trace');
  assert.equal(searchComponents({ intent: '', query: 'chat-bubble' })[0]?.id, 'bubble');
});

test('resolveComponentId, get_component_details, and runComponentSyntax resolve aliases and skillUri', () => {
  assert.equal(getComponentDetails('theme-toggle', 'astro').id, 'theme-switcher');
  assert.equal(resolveComponentId('sheet'), 'sheet');
  assert.equal(getComponentDetails('sheet', 'html').id, 'sheet');
  assert.equal(runComponentSyntax({ component: 'sheet' }).id, 'sheet');
  for (const [alias, expected] of [
    ['chat-bubble', 'bubble'],
    ['chat-message', 'message'],
    ['agent-trace', 'trace'],
    ['activity-trace', 'trace'],
    ['code', 'code-block'],
    ['pre', 'code-block'],
    ['file-attachment', 'attachment'],
    ['survey', 'questionnaire'],
    ['quiz', 'questionnaire'],
    ['rtl', 'direction'],
    ['chat-scroller', 'message-scroller'],
  ] as const) {
    assert.equal(resolveComponentId(alias), expected);
    assert.equal(getComponentDetails(alias, 'html').id, expected);
    const syn = runComponentSyntax({ component: alias });
    assert.equal(syn.id, expected);
    assert.equal(syn.skillUri, `basecoat://skills/components/${expected}`);
  }
  try {
    getComponentDetails('theme-togle', 'astro');
    assert.fail('expected unknown id');
  } catch (error) {
    assert.match((error as Error).message, /Did you mean theme-switcher/);
  }
});

test('all minimal templates pass static validation and complete result byte bounds across all 5 environments', () => {
  const environments = ['html', 'astro', 'react', 'vue', 'svelte'] as const;
  const metrics = [];
  for (const { id } of metadata) {
    for (const environment of environments) {
      const detail = getComponentDetails(id, environment);
      const bytes = responseBytes(detail);
      assert(bytes <= 1999, `${id}/${environment} exceeded 1999 bytes (${bytes})`);
      const syn = runComponentSyntax({ component: id, environment });
      assert.equal(syn.skillUri, `basecoat://skills/components/${id}`);
      assert(responseBytes(syn) <= 1999, `syntax ${id}/${environment} exceeded 1999 bytes`);
      if (environment === 'astro' || environment === 'html') {
        const issues = validateComposition(detail.markup).issues.filter(issue => {
          // field-group is an MCP-authored leaf whose curated class names are handled by validate.ts CURATED_COMPOSITION_CLASSES.
          if (id === 'field-group' && issue.rule === 'invalid-basecoat-class') return false;
          return true;
        });
        assert.deepEqual(issues, [], `${id}/${environment}`);
      }
      metrics.push({ id, environment, bytes });
    }
  }
  console.log('MCP detail byte metrics:', JSON.stringify(metrics.filter(m => m.environment === 'html')));
});

test('oversized details fail closed instead of returning broken JSON', () => {
  const oversized = structuredClone(registry);
  oversized.details.dialog!.markup_template = '<div>' + '界'.repeat(1000) + '</div>';
  assert.throws(() => getComponentDetails('dialog', 'astro', oversized), /1999/);
  assert.throws(() => assertDetailBudget({ text: '𐍈'.repeat(600) }), /1999/);
  assert.throws(() => getComponentDetails('__proto__', 'astro'), /Unknown/);
});

test('HTML uses local ordered scripts; Astro imports runtime before granular modules', () => {
  for (const id of ['tabs', 'dropdown-menu', 'code-block', 'carousel']) {
    const astro = getComponentDetails(id, 'astro').markup;
    assert(astro.includes('<script>'));
    assert(astro.indexOf("import 'basecoat-css/basecoat'") < astro.indexOf(`import 'basecoat-css/${id}'`));
    assert(!astro.includes('type="module"'));
    const html = getComponentDetails(id, 'html').markup;
    assert(html.indexOf('/assets/basecoat.min.js') < html.indexOf(`/assets/${id}.min.js`));
    assert(!html.includes('https://'));
  }
  for (const { id } of metadata) assert.deepEqual(getComponentDetails(id, 'astro').dependencies.css, ['basecoat-css/base']);
  assert.equal(getComponentDetails('dialog', 'astro').dependencies.js.length, 0);
  assert.match(getComponentDetails('dialog', 'astro').markup, /\.showModal\(\)/);
});

test('react, vue and svelte keep the component script in the setup comment', () => {
  for (const environment of ['react', 'vue', 'svelte'] as const) {
    for (const id of ['dialog', 'alert-dialog', 'toggle', 'toggle-group', 'chart']) {
      for (const { markup } of [getComponentDetails(id, environment), runComponentSyntax({ component: id, environment })]) {
        assert.match(markup, /<!-- Framework script setup:\n/, `${id}/${environment}`);
        assert.match(markup, /addEventListener/, `${id}/${environment} lost its script`);
        if (id === 'chart') assert(markup.includes("import 'basecoat-css/chart';") && markup.includes("chart('#metrics')"));
      }
    }
  }
});

test('an icon never pushes a dialog or alert-dialog reply over budget', () => {
  const icons = [undefined, ...componentSyntaxInputShape.icon.unwrap().options];
  for (const component of ['dialog', 'alert-dialog'])
    for (const environment of ['html', 'astro', 'react', 'vue', 'svelte'] as const)
      for (const state of COMPONENT_STATES)
        for (const size of [undefined, ...COMPONENT_SIZES])
          for (const icon of icons) {
            // Throws when the reply is over 1999 bytes.
            const { markup } = runComponentSyntax({ component, environment, state, size, icon });
            if (!icon) assert(!markup.includes('Script omitted'), `${component}/${environment}/${state}/${size}`);
          }
});

test('search ranks an exact component id or name first', () => {
  for (const { id, name } of metadata) {
    for (const query of [id, name]) {
      assert.equal(searchComponents({ query })[0]?.id, id, `query "${query}"`);
      assert.equal(searchComponents({ intent: query })[0]?.id, id, `intent "${query}"`);
    }
  }
});
