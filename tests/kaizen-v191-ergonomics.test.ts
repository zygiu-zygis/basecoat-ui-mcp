// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server/index.js';
import { MAX_DETAIL_BYTES, DEFAULT_STAGE_MAX_BYTES, responseBytes } from '../src/tools/budget.js';
import { runComponentSyntax, runComponentSyntaxBatch } from '../src/tools/component-syntax.js';
import { runCreativeDirector } from '../src/tools/creative-director.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runRulesEnforcer } from '../src/tools/rules-enforcer.js';
import { runSetupConfig } from '../src/tools/setup-config.js';
import { validateComposition } from '../src/tools/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const serverBin = join(root, 'dist', 'server', 'stdio.js');

test('basecoat_setup_config emits single style pack import and supports lean granular components mode', () => {
  const mira = runSetupConfig({ framework: 'astro', stylePack: 'mira', includeTypeset: true });
  assert.equal(mira.cssImports.includes('@import "basecoat-css";'), false);
  assert.ok(mira.cssImports.includes('@import "basecoat-css/mira";'));
  assert.ok(mira.cssImports.includes('@import "basecoat-css/typeset";'));
  assert.equal(mira.frameworkSetup.includes('@import "basecoat-css";'), false);

  const lean = runSetupConfig({
    framework: 'astro',
    stylePack: 'mira',
    components: ['button', 'card', 'badge'],
  });
  assert.ok(lean.cssImports.includes('@import "basecoat-css/base";'));
  assert.ok(lean.cssImports.includes('@import "basecoat-css/styles/mira";'));
  assert.ok(lean.cssImports.includes('@import "basecoat-css/components/badge.css";'));
  assert.ok(lean.cssImports.includes('@import "basecoat-css/components/button.css";'));
  assert.ok(lean.cssImports.includes('@import "basecoat-css/components/card.css";'));
  assert.deepEqual(lean.granularComponents, ['badge', 'button', 'card']);

  const dupStyle = validateComposition(
    '<style>@import "tailwindcss";\n@import "basecoat-css";\n@import "basecoat-css/mira";</style><main class="p-6"></main>',
  );
  assert(dupStyle.issues.some(i => i.rule === 'duplicate-style-pack-import'));
});

test('kpi-metric-tabular-nums and MET-01 ignore prose headings while flagging unaligned KPI numbers', () => {
  const prose = '<main class="p-6"><h1 class="text-3xl font-semibold">Apie Rokiškį</h1><h2 class="text-2xl font-semibold">2026 m. renginių kalendorius</h2></main>';
  const inspProse = runQualityInspector(prose);
  assert.equal(inspProse.score, 100);
  assert.equal(inspProse.syntaxViolations.length, 0);

  const rulesProse = runRulesEnforcer({ code: prose });
  assert.equal(rulesProse.valid, true);
  assert.deepEqual(rulesProse.violations, []);

  const badMetric = '<main class="p-6"><strong class="text-3xl font-semibold">$45,231.89</strong></main>';
  const inspBad = runQualityInspector(badMetric);
  assert(inspBad.syntaxViolations.some(v => v.rule === 'kpi-metric-tabular-nums'));
  assert(runRulesEnforcer({ code: badMetric }).violations?.some(v => v.rule === 'MET-01'));

  const ancestorTabular = '<main class="p-6"><div class="tabular-nums"><strong class="text-3xl font-semibold">$45,231</strong></div></main>';
  const inspAnc = runQualityInspector(ancestorTabular);
  assert.equal(inspAnc.score, 100);
  assert.equal(runRulesEnforcer({ code: ancestorTabular }).valid, true);
});

test('cdn-dependency allows canonical/RSS links while blocking external stylesheets and scripts', () => {
  const ssrHead = [
    '<!DOCTYPE html><html lang="lt"><head>',
    '<link rel="canonical" href="https://rokiskis.eu/apie/">',
    '<link rel="alternate" type="application/rss+xml" href="https://rokiskis.eu/rss.xml">',
    '</head><body><main class="p-6"><h1 class="text-3xl font-semibold">Apie</h1></main></body></html>',
  ].join('\n');
  const headReport = runQualityInspector(ssrHead);
  assert(!headReport.syntaxViolations.some(v => v.rule === 'cdn-dependency'));
  assert.equal(headReport.valid, true);

  const badCdn = '<head><link rel="stylesheet" href="https://cdn.example.com/a.css"><script src="https://cdn.example.com/a.js"></script></head>';
  const cdnIssues = validateComposition(badCdn).issues.filter(i => i.rule === 'cdn-dependency');
  assert.equal(cdnIssues.length, 2);
});

test('Astro frontmatter, PascalCase server tags, typeset-scroll, and < expressions pass at 100/A', () => {
  const astroPage = [
    '---',
    'const res = await fetch("https://example.invalid/api/data");',
    'const count = 3;',
    '---',
    '<Layout title="Test">',
    '  <main class="p-6">',
    '    <PhIcon name="info" />',
    '    {count < 5 && <p class="typeset-scroll">Ok</p>}',
    '  </main>',
    '</Layout>',
  ].join('\n');

  const report = runQualityInspector(astroPage, { environment: 'astro', stylePack: 'mira' });
  assert.equal(report.valid, true);
  assert.equal(report.score, 100);
  assert.equal(report.grade, 'A');
  assert.deepEqual(report.syntaxViolations, []);
});

test('color-contrast-wcag ignores hover/dark state variants and blends background alpha', () => {
  const hoverMenu = '<div class="bg-card"><button type="button" class="text-muted-foreground hover:bg-accent hover:text-accent-foreground">Diena</button></div>';
  assert.deepEqual(
    validateComposition(hoverMenu).issues.filter(i => i.rule === 'color-contrast-wcag'),
    [],
  );

  const alphaBg = '<span class="bg-primary/10 text-primary">Žyma</span>';
  assert.deepEqual(
    validateComposition(alphaBg).issues.filter(i => i.rule === 'color-contrast-wcag'),
    [],
  );

  const stillBad = '<div class="bg-primary text-primary">Klaida</div>';
  assert(validateComposition(stillBad).issues.some(i => i.rule === 'color-contrast-wcag'));
});

test('scoped <style> classes pass and DaisyUI relics emit migration hints', () => {
  const scoped = '<style>.card-hover { transition: transform 0.2s; }</style><div class="card card-hover p-6">Ok</div>';
  const scopedRes = validateComposition(scoped);
  assert.equal(scopedRes.valid, true);
  assert(!scopedRes.issues.some(i => i.rule === 'invalid-basecoat-class'));

  const daisy = '<div class="card-body">Senas</div>';
  const daisyRes = validateComposition(daisy);
  assert.equal(daisyRes.valid, false);
  const issue = daisyRes.issues.find(i => i.rule === 'invalid-basecoat-class');
  assert(issue);
  assert(issue.message.includes('Basecoat .card'));
});

test('cross-tool ergonomics: quality inspector stylePack/filePath, batch component syntax, cross-namespace hints, creative director intent', async () => {
  const dirRes = runCreativeDirector({ intent: 'editorial news', topic: 'spacing' });
  assert.equal(dirRes.stage, '2b-creative-director');
  assert.equal((dirRes as { topic?: string }).topic, 'whitespace');
  assert(responseBytes(dirRes) <= MAX_DETAIL_BYTES);

  assert.throws(() => runComponentSyntax({ component: 'sidebar-01' }), /basecoat_compose_stack/);

  const batch = runComponentSyntaxBatch({
    components: ['card', 'badge', 'breadcrumb'],
    environment: 'astro',
  });
  assert.equal(batch.batch, true);
  assert.equal(batch.total, 3);
  assert(responseBytes(batch) <= DEFAULT_STAGE_MAX_BYTES);

  const server = createServer(root);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'kaizen-v191-verifier', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const fileRes = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePath: 'tests/fixtures/offline-dashboard/src/pages/index.astro', stylePack: 'mira' },
    });
    assert.notEqual(fileRes.isError, true);
    const parsed = JSON.parse(((fileRes.content as Array<{ text: string }>)[0]!).text);
    assert.equal(parsed.stage, '4-quality-inspector');

    const batchRes = await client.callTool({
      name: 'basecoat_component_syntax',
      arguments: { components: ['card', 'badge'] },
    });
    assert.notEqual(batchRes.isError, true);
    const batchParsed = JSON.parse(((batchRes.content as Array<{ text: string }>)[0]!).text);
    assert.equal(batchParsed.batch, true);
    assert.equal(batchParsed.total, 2);
  } finally {
    await client.close();
    await server.close();
  }
});

test('CLI one-shot flags --help, --call, and --inspect execute cleanly', () => {
  const helpOut = execFileSync(process.execPath, [serverBin, '--help'], { encoding: 'utf8' });
  assert.ok(helpOut.includes('--inspect'));
  assert.ok(helpOut.includes('--call'));

  const callOut = execFileSync(
    process.execPath,
    [serverBin, '--call', 'search_components', '{"query":"card"}'],
    { encoding: 'utf8' },
  );
  const cards = JSON.parse(callOut);
  assert(Array.isArray(cards) && cards.some((c: { id: string }) => c.id === 'card'));

  const inspOut = execFileSync(
    process.execPath,
    [serverBin, '--inspect', join(root, 'tests/fixtures/offline-dashboard/src/pages/index.astro'), '--style-pack', 'mira'],
    { encoding: 'utf8' },
  );
  const insp = JSON.parse(inspOut);
  assert.equal(insp.stage, '4-quality-inspector');
});
