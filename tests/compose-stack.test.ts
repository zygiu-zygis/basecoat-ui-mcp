// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server/index.js';
import { runComposeStack, stacksCatalog } from '../src/tools/compose-stack.js';

const shells = stacksCatalog.stacks.filter(s => s.category === 'shell-stacks');
const content = stacksCatalog.stacks.filter(s => s.category !== 'shell-stacks');
// Only the first #toaster survives composition, so it is left out of containment checks.
const bare = (html: string) => html.replace(/<div\b[^>]*\bid="toaster"[^>]*>[\s\S]*?<\/div>\s*/g, '');
const stackHtml = (id: string) => bare(stacksCatalog.stacks.find(s => s.id === id)!.html);

test('a stack listed several times keeps every copy when another stack follows', () => {
  const [d, g] = ['date-range-export-header', 'agent-composer-attachments-stack'];
  const out = runComposeStack({ shellId: 'saas-multi-tenant-shell', stacks: { main: d!, kpi: d!, table: d!, 'recent-sales': g!, metrics: g! } });
  for (const id of [d!, g!]) {
    const copies = bare(out.html).split(stackHtml(id)).length - 1;
    assert.equal(copies, out.appliedStacks.filter(applied => applied === id).length, id);
  }
});

test('two overlays sent to other slots do not nest, on every shell', () => {
  const [a, b] = ['detail-drawer', 'confirmation-alert-dialog'];
  for (const shell of shells) {
    const html = bare(runComposeStack({ shellId: shell.id, stacks: { chart: a!, kpi: b! } }).html);
    assert(html.includes(stackHtml(a!)) && html.includes(stackHtml(b!)), shell.id);
  }
});

test('two stacks aimed at one slot are both kept, on every shell', () => {
  const lost: string[] = [];
  for (const shell of shells) {
    for (const first of content) {
      for (const second of content) {
        const out = runComposeStack({ shellId: shell.id, stacks: [first.id, second.id] });
        const html = bare(out.html);
        if (!html.includes(bare(first.html)) || !html.includes(bare(second.html))) {
          lost.push(`${shell.id}: ${first.id} + ${second.id}`);
        }
      }
    }
  }
  assert.deepEqual(lost.slice(0, 5), [], `${lost.length} calls lost a stack`);
});

test('stacks sharing a slot keep their call order', () => {
  const ids = ['kpi-4-col', 'kpi-sparkline-grid', 'kpi-compact-strip'];
  const { html } = runComposeStack({ shellId: 'sidebar-01', stacks: ids });
  const positions = ids.map(id => html.indexOf(stackHtml(id)));
  assert(positions.every(p => p >= 0), `missing a stack: ${positions}`);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('a main-content record key inserts into <main> instead of replacing it', () => {
  for (const key of ['main-content', 'Main-Content', '.*', '(']) {
    for (const stack of content) {
      const { html } = runComposeStack({ shellId: 'sidebar-01', stacks: { kpi: 'kpi-4-col', [key]: stack.id } });
      assert.equal(html.match(/<main\b/g)?.length, 1, `${key}: ${stack.id} dropped <main>`);
      assert(bare(html).includes(stackHtml('kpi-4-col')), `${key}: ${stack.id} dropped the earlier stack`);
      assert(bare(html).includes(bare(stack.html)), `${key}: ${stack.id} is missing`);
    }
  }
});

test('a shell ID inside stacks is rejected once a shell is set', () => {
  assert.throws(() => runComposeStack({ shellId: 'sidebar-01', stacks: ['topbar-shell'] }), /pass it as shellId/);
  assert.throws(() => runComposeStack({ stacks: { kpi: 'topbar-shell' } }), /pass it as shellId/);
});

test('stack is merged into a stacks record instead of being dropped', () => {
  const out = runComposeStack({ stack: 'kpi-4-col', stacks: { charts: 'area-revenue-stack' } });
  assert.deepEqual(out.appliedStacks, ['kpi-4-col', 'area-revenue-stack']);
});

test('includeController emits script src tags for html and imports for bundled environments', () => {
  const html = runComposeStack({ shellId: 'sidebar-01', includeController: true });
  assert(html.controllerScript?.startsWith('<script src="/assets/basecoat.min.js" defer></script>'), html.controllerScript);
  assert(!html.html.includes('import "basecoat-css/'), 'a classic <script> cannot hold import statements');
  assert(html.html.endsWith(html.controllerScript!));

  const astro = runComposeStack({ shellId: 'sidebar-01', includeController: true, environment: 'astro' });
  assert(astro.controllerScript?.startsWith('<script>\n  import "basecoat-css/basecoat";'), astro.controllerScript);
});

test('title is inserted literally and HTML-escaped', () => {
  for (const shellId of ['sidebar-01', 'ai-agent-studio-shell']) {
    const money = runComposeStack({ shellId, title: '$1M Pipeline $& $1' });
    assert(money.html.includes('>$1M Pipeline $&amp; $1</'), `${shellId} mangled $ sequences`);
    const tag = runComposeStack({ shellId, title: '<img src=x onerror="y">' });
    assert(tag.html.includes('>&lt;img src=x onerror=&quot;y&quot;&gt;</'), `${shellId} did not escape the title`);
    assert(!tag.html.includes('<img src=x'));
  }
});

test('an over-budget composition is returned whole or refused, never cut', async () => {
  const server = createServer(process.cwd());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'compose-stack-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const call = async (args: Record<string, unknown>) => {
    const res = await client.callTool({ name: 'basecoat_compose_stack', arguments: args });
    const text = (res.content as Array<{ text: string }>)[0]!.text;
    assert(Buffer.byteLength(text) <= 24_000);
    return { isError: res.isError === true, data: JSON.parse(text) };
  };
  try {
    const stacks = ['kpi-4-col', 'area-chart-overview', 'data-table-full-crud', 'recent-sales-feed', 'detail-drawer'];
    const five = await call({ stacks, includeController: true });
    assert.equal(five.isError, false);
    assert.equal(five.data.truncated, undefined);
    assert.deepEqual(five.data.appliedStacks, stacks);
    assert(five.data.componentsUsed.length > 0 && five.data.dependencies.js.length > 0);
    assert(five.data.html.includes('</table>') && five.data.html.includes('Order Details'), 'table or drawer cut');
    assert(!five.data.html.includes('[truncated]'));
    assert.deepEqual(five.data.availableStacksByCategory, {});
    assert.match(five.data.nextStep, /list=true/);

    const huge = await call({ stacks: content.slice(0, 12).map(s => s.id) });
    assert.equal(huge.isError, true);
    assert.match(huge.data.error, /Pass fewer stacks/);

    const small = await call({ shellId: 'sidebar-02' });
    assert(Object.keys(small.data.availableStacksByCategory).length > 0);
  } finally {
    await client.close();
    await server.close();
  }
});

test('every four largest stacks still fit one reply on the largest shells', async () => {
  const { fitComposeStackOutput } = await import('../src/tools/compose-stack.js');
  const largest = [...content].sort((a, b) => Buffer.byteLength(b.html) - Buffer.byteLength(a.html)).slice(0, 4).map(s => s.id);
  for (const shell of shells) {
    for (const environment of ['html', 'astro'] as const) {
      const out = runComposeStack({ shellId: shell.id, stacks: largest, includeController: true, environment });
      assert.doesNotThrow(() => fitComposeStackOutput(out), shell.id);
    }
  }
});
