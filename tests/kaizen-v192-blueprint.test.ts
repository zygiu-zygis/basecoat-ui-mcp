// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { handleApplyDesignPatch, handleBeginDesign, handleGetDesignContext } from '../src/macros/tools.js';
import { handleGetFsmRecipe } from '../src/semantics/tools.js';
import { MAX_DETAIL_BYTES, responseBytes } from '../src/tools/budget.js';
import { runComposeStack } from '../src/tools/compose-stack.js';
import { runCreativeDirector } from '../src/tools/creative-director.js';
import { parseHtmlWithDiagnostics } from '../src/tools/html.js';
import { runPageArchitect } from '../src/tools/page-architect.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const stdioBin = join(root, 'dist', 'server', 'stdio.js');

test('v1.9.2 html parser handles Astro fragments and self-closing script/style tags cleanly', () => {
  const astroSource = `---
import Layout from '../layouts/Layout.astro';
const schema = { "@type": "WebSite" };
---
<Layout title="Rokiškis">
  <>
    <main id="main-content" class="flex flex-col gap-4">
      <h1 class="text-2xl font-semibold">Renginiai</h1>
    </main>
  </>
  <script is:inline type="application/ld+json" set:html={JSON.stringify(schema)} />
</Layout>`;
  const parsed = parseHtmlWithDiagnostics(astroSource);
  assert.equal(parsed.diagnostics.length, 0);

  const report = validateComposition(astroSource, { environment: 'astro', stylePack: 'mira' });
  assert.equal(report.issues.filter(i => i.severity === 'error').length, 0);
  assert.equal(report.issues.some(i => i.rule.startsWith('html-parser-')), false);
});

test('v1.9.2 deduplicates dynamic-attributes in validateComposition and scores dynamic Astro components 100 A in inspector', () => {
  const dynamicAstro = `---
const items = [{ id: 1, label: 'Pirmas' }, { id: 2, label: 'Antras' }];
---
<ul class="flex flex-col gap-2">
  {items.map(item => (
    <li class:list={['card p-4']} data-id={item.id}>
      <button type="button" class="btn" data-state="default" aria-pressed={item.id === 1 ? 'true' : 'false'}>{item.label}</button>
    </li>
  ))}
</ul>`;
  const valReport = validateComposition(dynamicAstro, { environment: 'astro', stylePack: 'mira' });
  const dynWarnings = valReport.issues.filter(i => i.rule === 'dynamic-attributes');
  assert.equal(dynWarnings.length, 1);

  const inspected = runQualityInspector(dynamicAstro, { environment: 'astro', stylePack: 'mira' });
  assert.equal(inspected.summary.errors, 0);
  assert.equal(inspected.summary.warnings, 0);
  assert.equal(inspected.summary.info, 1);
  assert.equal(inspected.score, 100);
  assert.equal(inspected.grade, 'A');
});

test('v1.9.2 discovers custom classes from project global.css under projectRoot', async () => {
  const tempRoot = await mkdtemp(join(tmpdir(), 'basecoat-proj-css-'));
  try {
    const stylesDir = join(tempRoot, 'apps', 'web', 'src', 'styles');
    await mkdir(stylesDir, { recursive: true });
    await writeFile(
      join(stylesDir, 'global.css'),
      '.calendar-day { display: grid; gap: 0.25rem; }\n.badge-custom { padding: 0.25rem; }\n',
      'utf8',
    );
    const inspected = runQualityInspector('<main><div class="calendar-day"><span class="badge-custom">14</span></div></main>', {
      projectRoot: tempRoot,
      stylePack: 'mira',
    });
    assert.equal(inspected.summary.errors, 0);
    assert.equal(inspected.score, 100);
    assert.equal(inspected.grade, 'A');
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('v1.9.2 basecoat_page_architect exposes 211 blueprints with shellKind and anti-slop requirements within byte budget', () => {
  const listing = runPageArchitect({ list: true, limit: 30, offset: 0 });
  assert.equal(listing.list, true);
  assert(listing.total >= 200);
  assert(Array.isArray(listing.pageIds) && listing.pageIds.length > 0);
  assert(responseBytes(listing) <= MAX_DETAIL_BYTES);

  const editorial = runPageArchitect({ intent: 'news article' });
  assert.equal(editorial.matched, true);
  assert.equal(editorial.shellKind, 'editorial');
  assert(!editorial.scaffoldHtml.includes('class="sidebar'));
  assert(!editorial.scaffoldHtml.includes('Acme'));
  assert(editorial.blueprint.suggestedComponents.length >= 3);
  assert(responseBytes(editorial) <= MAX_DETAIL_BYTES);

  const dashboard = runPageArchitect({ pageId: 'analytics-dashboard' });
  assert.equal(dashboard.matched, true);
  assert.equal(dashboard.shellKind, 'workspace');
  assert(dashboard.blueprint.antiSlopRequirements && dashboard.blueprint.antiSlopRequirements.length > 0);
  assert(dashboard.blueprint.suggestedComponents.length >= 3);
  assert(dashboard.blueprint.suggestedComponents.includes('sidebar'));
  assert(responseBytes(dashboard) <= MAX_DETAIL_BYTES);
});

test('v1.9.2 basecoat_creative_director supports anti-slop, design-trends, icons, images, and motion within byte budget', () => {
  for (const topic of ['anti-slop', 'composition', 'icons', 'images', 'motion', 'design-trends'] as const) {
    const res = runCreativeDirector({ topic, trend: true, stylePack: 'mira' });
    assert.equal(res.stage, '2b-creative-director');
    assert(res.guidance);
    assert(responseBytes(res) <= MAX_DETAIL_BYTES, `${topic} exceeded ${MAX_DETAIL_BYTES} bytes`);
  }
});

test('v1.9.2 compose_stack list/includeController, get_fsm_recipe controller, and apply_design_patch optional lock/opId', async () => {
  const stackList = runComposeStack({ list: true });
  assert.equal(stackList.list, true);
  assert(stackList.shells.includes('inset-shell'));

  const composed = runComposeStack({
    shellId: 'inset-shell',
    stacks: ['kpi-4-col-delta', 'area-revenue-stack', 'data-table-full-crud'],
    includeController: true,
  });
  assert(composed.controllerScript && composed.controllerScript.includes('/assets/basecoat.min.js'));
  assert(composed.html.includes('<script src='));
  assert(Array.isArray(composed.chartBlueprints) && composed.chartBlueprints.length > 0);

  const fsmCtrl = await handleGetFsmRecipe({ recipe: 'tabs', section: 'controller' });
  const fsmJson = JSON.parse((fsmCtrl.content[0] as { text: string }).text) as { items: Array<{ item: { controllerImport: string } }> };
  assert.equal(fsmJson.items[0]?.item.controllerImport, 'basecoat-css/tabs');

  const tempRoot = await mkdtemp(join(tmpdir(), 'basecoat-patch-opt-'));
  try {
    await handleBeginDesign({ designId: 'opt-d1', profile: 'app-default', operationId: 'init-1' }, tempRoot);
    const patched = await handleApplyDesignPatch({
      designId: 'opt-d1',
      operations: [{ op: 'set_decision', scope: 'project', key: 'density', value: 'compact' }],
    }, tempRoot);
    assert.notEqual(patched.isError, true);

    const ctx = await handleGetDesignContext({ view: 'decisions', designId: 'opt-d1' }, tempRoot);
    const ctxText = (ctx.content[0] as { text: string }).text;
    assert(ctxText.includes('compact'));
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('v1.9.2 stdio CLI handles large >70KB stdin pipe without EAGAIN', () => {
  const largeHtml = '<main class="p-4 flex flex-col gap-2">' + '<p class="text-sm text-foreground">Rokiškis</p>'.repeat(2000) + '</main>';
  assert(Buffer.byteLength(largeHtml, 'utf8') > 70_000);
  const out = execFileSync(process.execPath, [stdioBin, '--inspect', '-', '--style-pack', 'mira'], {
    input: largeHtml,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  const parsed = JSON.parse(out) as { score: number; grade: string; summary: { errors: number } };
  assert.equal(parsed.summary.errors, 0);
  assert.equal(parsed.score, 100);
  assert.equal(parsed.grade, 'A');
});
