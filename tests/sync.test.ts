import assert from 'node:assert/strict';
import test from 'node:test';
import { registry } from '../src/registry/index.js';
import { buildSnapshot, parseSyncArgs, scrapeComponent, MCP_ONLY_LEAVES } from '../scripts/sync.js';

function fixtures() {
  const cssClasses = [
    'accordion', 'alert', 'alert-dialog', 'attachment', 'avatar', 'badge', 'breadcrumb',
    'btn', 'bubble', 'button-group', 'calendar', 'card', 'carousel', 'chart', 'checkbox',
    'code-block', 'collapsible', 'combobox', 'command', 'context-menu', 'data-table',
    'date-picker', 'dialog', 'drawer', 'dropdown-menu', 'empty', 'field', 'hover-card',
    'input', 'input-group', 'input-otp', 'item', 'kbd', 'label', 'marker', 'menubar',
    'message', 'native-select', 'navigation-menu', 'pagination', 'popover', 'progress',
    'questionnaire', 'radio-group', 'resizable', 'scroll-area', 'select', 'sheet',
    'sidebar', 'skeleton', 'slider', 'spinner', 'switch', 'table', 'tabs', 'textarea',
    'theme-switcher', 'toast', 'toggle', 'toggle-group', 'tooltip', 'trace',
  ];
  const sources: Record<string, string> = {
    'package.json': JSON.stringify({
      version: '1.4.5',
      exports: {
        '.': './dist/basecoat.css',
        './base': './dist/basecoat-base.css',
        './basecoat': './dist/js/basecoat.js',
        './accordion': './dist/js/accordion.js',
        './carousel': './dist/js/carousel.js',
        './chart': './dist/js/chart.js',
        './code-block': './dist/js/code-block.js',
        './combobox': './dist/js/combobox.js',
        './command': './dist/js/command.js',
        './context-menu': './dist/js/context-menu.js',
        './date-picker': './dist/js/date-picker.js',
        './drawer': './dist/js/drawer.js',
        './dropdown-menu': './dist/js/dropdown-menu.js',
        './input-otp': './dist/js/input-otp.js',
        './menubar': './dist/js/menubar.js',
        './navigation-menu': './dist/js/navigation-menu.js',
        './popover': './dist/js/popover.js',
        './range': './dist/js/range.js',
        './resizable': './dist/js/resizable.js',
        './select': './dist/js/select.js',
        './sidebar': './dist/js/sidebar.js',
        './tabs': './dist/js/tabs.js',
        './toast': './dist/js/toast.js',
      },
    }),
    'src/css/components/all.css': cssClasses.map(c => `.${c} {}`).join(' '),
  };
  for (const { id, name } of registry.index) {
    if (MCP_ONLY_LEAVES.has(id)) continue;
    sources[`site/src/docs/components/${id}.mdx`] = `# ${name}\n<Preview><div class="${id === 'button' ? 'btn' : id}" data-variant="outline"></div></Preview>`;
  }
  const tree = { sha: 'a'.repeat(40), truncated: false, tree: Object.keys(sources).map(path => ({ path, type: 'blob' })) };
  return { cssClasses, sources, tree, read: async (path: string) => { if (!(path in sources)) throw new Error(`Missing fixture: ${path}`); return sources[path]!; } };
}

test('sync extracts variants/classes deterministically and retains curated skeletons', async () => {
  const fixture = fixtures();
  const first = await buildSnapshot(registry, fixture.tree, fixture.read);
  const second = await buildSnapshot(registry, { ...fixture.tree, tree: [...fixture.tree.tree].reverse() }, fixture.read);
  assert.deepEqual(first, second);
  assert.deepEqual(first.details, registry.details);
  assert.equal(first.upstream.revision, 'a'.repeat(40));
  assert.equal(first.upstream.components.length, 66);
  assert.deepEqual(first.upstream.css_classes, fixture.cssClasses);
  const scraped = scrapeComponent('button', '# Button\n<button class="btn btn" data-variant="outline|primary">');
  assert.deepEqual(scraped.variants, ['outline', 'primary']);
  assert.deepEqual(scraped.classes, ['btn']);
});

test('sync requires an explicit immutable commit SHA', () => {
  assert.throws(
    () => parseSyncArgs([]),
    /explicit 40-character upstream commit SHA/,
  );
  assert.throws(
    () => parseSyncArgs(['--ref', 'main']),
    /40-character hexadecimal commit SHA/,
  );
  assert.deepEqual(
    parseSyncArgs(['--ref', 'A'.repeat(40), '--check']),
    { ref: 'a'.repeat(40), check: true },
  );
});

test('sync permits the documented chart canvas root but preserves other root checks', async () => {
  const fixture = fixtures();
  fixture.sources['site/src/docs/components/chart.mdx'] = '# Chart\n<Preview class="w-full"><canvas></canvas></Preview>';
  const snapshot = await buildSnapshot(registry, fixture.tree, fixture.read);
  assert.deepEqual(snapshot.upstream.components.find(component => component.id === 'chart')?.classes, ['w-full']);

  fixture.sources['site/src/docs/components/button.mdx'] = '# Button\n<Preview><button>Save</button></Preview>';
  await assert.rejects(buildSnapshot(registry, fixture.tree, fixture.read), /Root class changed: btn/);
});

test('sync refuses truncated or moved upstream trees, missing exports and major upgrades', async () => {
  const fixture = fixtures();
  await assert.rejects(buildSnapshot(registry, { ...fixture.tree, truncated: true }, fixture.read), /truncated/);
  await assert.rejects(buildSnapshot(registry, { ...fixture.tree, tree: [] }, fixture.read), /paths changed/);
  fixture.sources['package.json'] = JSON.stringify({ version: '2.0.0', exports: {} });
  await assert.rejects(buildSnapshot(registry, fixture.tree, fixture.read), /major version/);
  fixture.sources['package.json'] = JSON.stringify({ version: '1.4.6', exports: { '.': 'css' } });
  await assert.rejects(buildSnapshot(registry, fixture.tree, fixture.read), /export disappeared/);
});

test('sync preserves the original registry when upstream fetch fails', async () => {
  const before = JSON.stringify(registry);
  const fixture = fixtures();
  await assert.rejects(buildSnapshot(registry, fixture.tree, async () => { throw new Error('offline'); }), /offline/);
  assert.equal(JSON.stringify(registry), before);
  assert.throws(() => scrapeComponent('broken', '<p>No title</p>'), /no title/);
});

test('sync refuses a stale release that would downgrade the registry', async () => {
  const fixture = fixtures();
  const current = structuredClone(registry);
  current.upstream.version = '1.4.5';
  fixture.sources['package.json'] = JSON.stringify({ version: '1.4.4', exports: {} });
  await assert.rejects(buildSnapshot(current, fixture.tree, fixture.read), /downgrade/);
});
