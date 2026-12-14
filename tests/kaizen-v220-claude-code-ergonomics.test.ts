import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { handleGetRhythmRules } from '../src/semantics/tools.js';
import { createServer } from '../src/server/index.js';
import { MAX_DETAIL_BYTES, responseBytes } from '../src/tools/budget.js';
import { runComponentSyntax, runComponentSyntaxBatch } from '../src/tools/component-syntax.js';
import { runPageArchitect } from '../src/tools/page-architect.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const serverBin = join(root, 'dist', 'server', 'stdio.js');

test('v2.2.0 get_component_details, get_component_html, and search_components accept component alias', async () => {
  const server = createServer(root);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'kaizen-v220-verifier', version: '2.2.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const detailsRes = await client.callTool({ name: 'get_component_details', arguments: { component: 'tabs' } });
    assert.notEqual(detailsRes.isError, true);
    const detailsText = (detailsRes.content as Array<{ text: string }>)[0]!.text;
    const details = JSON.parse(detailsText) as { id: string };
    assert.equal(details.id, 'tabs');

    const htmlRes = await client.callTool({ name: 'get_component_html', arguments: { component: 'badge' } });
    assert.notEqual(htmlRes.isError, true);
    const htmlPayload = JSON.parse((htmlRes.content as Array<{ text: string }>)[0]!.text) as { id: string };
    assert.equal(htmlPayload.id, 'badge');

    const searchRes = await client.callTool({ name: 'search_components', arguments: { component: 'drawer' } });
    assert.notEqual(searchRes.isError, true);
    const matches = JSON.parse((searchRes.content as Array<{ text: string }>)[0]!.text) as Array<{ id: string }>;
    assert(matches.some(m => m.id === 'drawer'), `expected drawer in ${JSON.stringify(matches)}`);
  } finally {
    await client.close();
    await server.close();
  }
});

test('v2.2.0 basecoat_component_syntax supports size param in single & batch modes within byte budget', () => {
  const single = runComponentSyntax({ component: 'button', size: 'sm' });
  assert.equal(single.size, 'sm');
  assert.match(single.markup, /data-size="sm"/);
  assert(single.sizeHeights?.mira.includes('28px'), 'expected Mira height ladder on button');
  assert(responseBytes(single) <= MAX_DETAIL_BYTES, `single button exceeded detail budget: ${responseBytes(single)}`);

  const batch = runComponentSyntaxBatch({ components: ['button', 'input'], size: 'lg' });
  assert.equal(batch.items.length, 2);
  for (const item of batch.items) {
    assert.equal(item.size, 'lg');
    assert.match(item.markup, /data-size="lg"/);
  }
});

test('v2.2.0 get_rhythm_rules accepts profileId/density/densityProfile aliases and limit up to 100', async () => {
  const byProfileId = await handleGetRhythmRules({ profileId: 'compact', limit: 50 });
  assert.notEqual(byProfileId.isError, true);
  const p1 = JSON.parse((byProfileId.content[0] as { text: string }).text) as { rhythmRules: { total: number } };
  assert(p1.rhythmRules.total > 0);

  const byDensity = await handleGetRhythmRules({ density: 'mira', limit: 100 });
  assert.notEqual(byDensity.isError, true);
  const p2 = JSON.parse((byDensity.content[0] as { text: string }).text) as { rhythmRules: { total: number } };
  assert(p2.rhythmRules.total > 0);
});

test('v2.2.0 basecoat_page_architect auto-lists on shellKind/saasArchetype and hints compose_stack for shell IDs', () => {
  const editorial = runPageArchitect({ shellKind: 'editorial' }) as unknown as {
    list?: boolean;
    total: number;
    pageIds: string[];
  };
  assert.equal(editorial.list, true);
  assert(editorial.total > 0 && editorial.pageIds.includes('news-article'));

  assert.throws(
    () => runPageArchitect({ pageId: 'editorial-portal-shell' }),
    /basecoat_compose_stack.*shellId:\s*"editorial-portal-shell"/,
  );
});

test('v2.2.0 spacing-rhythm allows -m*-px hairline overlap while flagging structural negative margins', () => {
  const okTab = '<div class="border-b border-border"><button type="button" class="btn -mb-px border-b-2">Active</button></div>';
  const okComp = validateComposition(okTab, { stylePack: 'mira' });
  assert.equal(
    okComp.issues.filter(i => i.rule === 'spacing-rhythm').length,
    0,
    `unexpected spacing-rhythm on -mb-px: ${JSON.stringify(okComp.issues)}`,
  );

  const okMtPx = '<div class="-mt-px border-t border-border">Divider</div>';
  assert.equal(validateComposition(okMtPx, { stylePack: 'mira' }).issues.filter(i => i.rule === 'spacing-rhythm').length, 0);

  const badMargin = '<main><ol class="-ml-2 -mx-4 -mt-12 flex"><li>Item</li></ol></main>';
  const badComp = validateComposition(badMargin, { stylePack: 'mira' });
  assert(
    badComp.issues.filter(i => i.rule === 'spacing-rhythm').length >= 3,
    `expected spacing-rhythm warnings for -ml-2/-mx-4/-mt-12: ${JSON.stringify(badComp.issues)}`,
  );
});

test('v2.2.0 inspects Astro frontmatter const class strings via class={var} and template literals', () => {
  const badAstro = [
    '---',
    'const baseCard = "card max-w-prose";',
    'const shiftedCard = `${baseCard} -mt-12`;',
    '---',
    '<main class="p-6 flex flex-col gap-4">',
    '  <article class={baseCard}>Direct var</article>',
    '  <section class={`p-4 ${shiftedCard}`}>Interpolated var</section>',
    '</main>',
  ].join('\n');

  const badInsp = runQualityInspector(badAstro, { environment: 'astro', stylePack: 'mira' });
  const rules = new Set(badInsp.syntaxViolations.map(v => v.rule));
  assert(rules.has('card-max-w-prose'), `expected card-max-w-prose from frontmatter const: ${JSON.stringify(badInsp)}`);
  assert(rules.has('spacing-rhythm'), `expected spacing-rhythm from -mt-12 template const: ${JSON.stringify(badInsp)}`);

  const cleanAstro = [
    '---',
    'const tabActive = "btn -mb-px border-b-2 border-primary";',
    '---',
    '<div class="flex border-b border-border"><button type="button" class={tabActive}>Tab</button></div>',
  ].join('\n');
  const cleanInsp = runQualityInspector(cleanAstro, { environment: 'astro', stylePack: 'mira' });
  assert.equal(cleanInsp.summary.errors, 0, JSON.stringify(cleanInsp));
  assert.equal(cleanInsp.summary.warnings, 0, JSON.stringify(cleanInsp));
});

test('v2.2.0 CLI multi-file --inspect supports external scratchpad paths with --project-root CSS discovery', async () => {
  const tmpBase = await mkdtemp(join(tmpdir(), 'basecoat-v220-scratch-'));
  const repoRoot = join(tmpBase, 'repo');
  const scratchDir = join(tmpBase, 'scratch');
  try {
    await mkdir(join(repoRoot, 'src', 'styles'), { recursive: true });
    await mkdir(scratchDir, { recursive: true });
    await writeFile(join(repoRoot, 'src', 'styles', 'global.css'), '.custom-hero-pill { display: inline-flex; }\n');

    const aAstro = join(scratchDir, 'A.astro');
    const bAstro = join(scratchDir, 'B.astro');
    await writeFile(aAstro, '---\nconst tabCls = "btn -mb-px";\n---\n<button type="button" class={`custom-hero-pill ${tabCls}`}>A</button>\n');
    await writeFile(bAstro, '---\n---\n<section class="custom-hero-pill p-4">B</section>\n');

    const out = execFileSync(
      process.execPath,
      [serverBin, '--project-root', repoRoot, '--inspect', aAstro, bAstro, '--style-pack', 'mira'],
      { encoding: 'utf8' },
    );
    const report = JSON.parse(out) as {
      batch: boolean;
      total: number;
      passedCount: number;
      failedCount: number;
      perfectCount: number;
      problemFiles: unknown[];
    };
    assert.equal(report.batch, true);
    assert.equal(report.total, 2);
    assert.equal(report.passedCount, 2);
    assert.equal(report.failedCount, 0);
    assert.equal(report.perfectCount, 2, JSON.stringify(report));
    assert.equal(report.problemFiles.length, 0);
  } finally {
    await rm(tmpBase, { recursive: true, force: true });
  }
});

test('v2.2.1 discovers exported ui-classes.ts constants from projectRoot and exposes catalog pages/principles resources', async () => {
  const repoRoot = await mkdtemp(join(tmpdir(), 'basecoat-v221-shared-consts-'));
  try {
    await mkdir(join(repoRoot, 'apps', 'web', 'src', 'lib'), { recursive: true });
    await writeFile(
      join(repoRoot, 'apps', 'web', 'src', 'lib', 'ui-classes.ts'),
      [
        'export const KANSO_BADGE_CLASS = "badge font-mono text-xs text-muted-foreground tabular-nums";',
        'export const BAD_SHARED_CARD = "card max-w-prose";',
        '',
      ].join('\n'),
    );

    const server = createServer(repoRoot);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'kaizen-v221-verifier', version: '2.2.1' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const badRes = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: {
          environment: 'astro',
          stylePack: 'mira',
          code: '---\nimport { BAD_SHARED_CARD } from "../lib/ui-classes";\n---\n<article class={BAD_SHARED_CARD}>Bad shared card</article>\n',
        },
      });
      const badPayload = JSON.parse((badRes.content as Array<{ text: string }>)[0]!.text) as {
        syntaxViolations: Array<{ rule: string }>;
      };
      assert(
        badPayload.syntaxViolations.some(v => v.rule === 'card-max-w-prose'),
        `expected card-max-w-prose from shared ui-classes.ts: ${JSON.stringify(badPayload)}`,
      );

      const goodRes = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: {
          environment: 'astro',
          stylePack: 'mira',
          code: '---\nimport { KANSO_BADGE_CLASS } from "../lib/ui-classes";\n---\n<span class={KANSO_BADGE_CLASS}>12</span>\n',
        },
      });
      const goodPayload = JSON.parse((goodRes.content as Array<{ text: string }>)[0]!.text) as {
        score: number;
        summary: { errors: number; warnings: number };
      };
      assert.equal(goodPayload.score, 100, JSON.stringify(goodPayload));
      assert.equal(goodPayload.summary.errors, 0);
      assert.equal(goodPayload.summary.warnings, 0);

      const { tools } = await client.listTools();
      const pageArchTool = tools.find(t => t.name === 'basecoat_page_architect');
      assert(pageArchTool?.description?.includes('211'), `expected 211 blueprints advertised: ${pageArchTool?.description}`);

      const pagesCatalog = await client.readResource({ uri: 'basecoat://catalog/pages' });
      assert((pagesCatalog.contents[0] as { text: string }).text.includes('news-article'));
      const principlesCatalog = await client.readResource({ uri: 'basecoat://catalog/principles' });
      assert((principlesCatalog.contents[0] as { text: string }).text.includes('originality_evidence'));
    } finally {
      await client.close();
      await server.close();
    }
  } finally {
    await rm(repoRoot, { recursive: true, force: true });
  }
});
