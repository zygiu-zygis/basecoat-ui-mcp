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
import { runPageArchitect } from '../src/tools/page-architect.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const serverBin = join(root, 'dist', 'server', 'stdio.js');

test('v2.1.0 get_rhythm_rules accepts compact/comfortable/style-pack aliases while rejecting bogus profiles', async () => {
  for (const profile of ['compact', 'comfortable', 'mira'] as const) {
    const res = await handleGetRhythmRules({ profile, family: 'spacing' });
    assert.notEqual(res.isError, true, `expected ${profile} to succeed`);
    const payload = JSON.parse((res.content[0] as { text: string }).text) as { rhythmRules: { total: number } };
    assert(payload.rhythmRules.total > 0);
  }
  const bogus = await handleGetRhythmRules({ profile: 'nonexistent-xyz' });
  assert.equal(bogus.isError, true);
});

test('v2.1.0 catches Basecoat layout/theme traps (.card+max-w-prose, .fieldset+items-center, secondary==card, monolithic import, mira height mismatch, grid min-w-0)', () => {
  const html = [
    '<style>',
    '  @import "basecoat-css/mira";',
    '  :root { --card: oklch(1 0 0); --secondary: oklch(1 0 0); }',
    '  select.select { appearance: none; background-image: var(--chev); }',
    '</style>',
    '<main class="p-6 flex flex-col gap-4">',
    '  <div class="card max-w-prose p-6">Narrow card trap</div>',
    '  <fieldset class="fieldset items-center"><legend>Filter</legend></fieldset>',
    '  <div class="field"><div class="flex flex-wrap gap-2" role="group" aria-label="Tags"><button type="button" class="btn">All</button></div></div>',
    '  <form class="flex items-center gap-2">',
    '    <input class="input h-9" type="search" aria-label="Search" />',
    '    <button class="btn" type="submit">Go</button>',
    '  </form>',
    '  <section class="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">',
    '    <select class="select h-9" aria-label="Type"><option>All</option></select>',
    '    <button class="btn" type="submit">Filter</button>',
    '  </section>',
    '  <a href="/place" class="card p-4"><a href="/kvr">KVR</a></a>',
    '  <ul class="grid grid-cols-1 gap-4">',
    '    <li class="list-none"><div class="flex min-w-0"><span class="truncate">Very long headline</span></div></li>',
    '  </ul>',
    '</main>',
  ].join('\n');

  const comp = validateComposition(html, { stylePack: 'mira' });
  const rules = new Set(comp.issues.map(i => i.rule));
  for (const expected of [
    'monolithic-basecoat-css',
    'secondary-card-surface-collision',
    'select-webkit-appearance',
    'card-max-w-prose',
    'fieldset-items-center',
    'field-role-group-direction',
    'inline-control-height-mismatch',
    'a11y-nested-interactive',
    'grid-child-min-w-0',
  ]) {
    assert(rules.has(expected), `expected rule ${expected} in ${JSON.stringify([...rules])}`);
  }
  const heightMismatches = comp.issues.filter(i => i.rule === 'inline-control-height-mismatch');
  assert(heightMismatches.length >= 2, 'expected inline-control-height-mismatch on both flex row and multi-col grid bar');

  const insp = runQualityInspector(html, { stylePack: 'mira' });
  const fixRules = insp.autoFixSuggestions.map(s => s.rule);
  assert.equal(new Set(fixRules).size, fixRules.length, 'autoFixSuggestions must be deduplicated by rule');
});

test('v2.1.0 auto-infers enclosing monorepo projectRoot, discovers .js hooks in components/, and supports batch filePaths & CLI --inspect dir/--version', async () => {
  const parentRoot = await mkdtemp(join(tmpdir(), 'basecoat-v210-monorepo-'));
  const repoRoot = join(parentRoot, 'subrepo');
  try {
    await mkdir(join(repoRoot, '.git'), { recursive: true });
    await mkdir(join(repoRoot, 'apps', 'web', 'src', 'styles'), { recursive: true });
    await mkdir(join(repoRoot, 'apps', 'web', 'src', 'components', 'ui'), { recursive: true });
    await writeFile(join(repoRoot, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n');
    await writeFile(join(repoRoot, 'apps', 'web', 'src', 'styles', 'global.css'), '.calendar-day-grid { display: grid; }\n');
    await writeFile(
      join(repoRoot, 'apps', 'web', 'src', 'components', 'ui', 'binder.js'),
      'el.classList.toggle("calendar-day-selected", true); panel.className = "calendar-day-panel hidden";\n',
    );
    const astroFile = join(repoRoot, 'apps', 'web', 'src', 'components', 'Cal.astro');
    await writeFile(
      astroFile,
      '---\n---\n<section class="calendar-day-grid"><button type="button" class="btn calendar-day-selected">14</button><div class="calendar-day-panel">Ok</div></section>\n',
    );

    // MCP server launched from parentRoot auto-infers repoRoot when inspecting relative filePath
    const server = createServer(parentRoot);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'kaizen-v210-verifier', version: '1.0.0' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const singleRes = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: { filePath: 'subrepo/apps/web/src/components/Cal.astro', stylePack: 'mira' },
      });
      assert.notEqual(singleRes.isError, true);
      const single = JSON.parse(((singleRes.content as Array<{ text: string }>)[0]!).text) as { score: number; summary: { errors: number } };
      assert.equal(single.summary.errors, 0, JSON.stringify(single));
      assert.equal(single.score, 100);

      const batchRes = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: {
          projectRoot: 'subrepo',
          filePaths: ['apps/web/src/components/Cal.astro'],
          stylePack: 'mira',
        },
      });
      assert.notEqual(batchRes.isError, true);
      const batch = JSON.parse(((batchRes.content as Array<{ text: string }>)[0]!).text) as { batch: boolean; total: number; perfectCount: number; problemFiles: unknown[] };
      assert.equal(batch.batch, true);
      assert.equal(batch.total, 1);
      assert.equal(batch.perfectCount, 1);
      assert.equal(batch.problemFiles.length, 0);
    } finally {
      await client.close();
      await server.close();
    }

    // CLI --version & directory --inspect
    const versionOut = execFileSync(process.execPath, [serverBin, '--version'], { encoding: 'utf8' }).trim();
    assert.match(versionOut, /^2\.\d+\.\d+$/);

    const cliBatchOut = execFileSync(
      process.execPath,
      [serverBin, '--inspect', join(repoRoot, 'apps', 'web', 'src'), '--style-pack', 'mira'],
      { encoding: 'utf8' },
    );
    const cliBatch = JSON.parse(cliBatchOut) as { batch: boolean; total: number; passedCount: number; failedCount: number };
    assert.equal(cliBatch.batch, true);
    assert.equal(cliBatch.total, 1);
    assert.equal(cliBatch.passedCount, 1);
    assert.equal(cliBatch.failedCount, 0);
  } finally {
    await rm(parentRoot, { recursive: true, force: true });
  }
});

test('v2.1.0 basecoat_page_architect({ list: true }) returns all 211 IDs in one call and filters by shellKind/saasArchetype', () => {
  const full = runPageArchitect({ list: true });
  assert.equal(full.list, true);
  assert.equal(full.pageIds.length, full.total);
  assert(full.pageIds.length >= 211);

  const editorial = runPageArchitect({ list: true, shellKind: 'editorial' });
  assert(editorial.total > 0 && editorial.pageIds.length === editorial.total);
  assert(editorial.pageIds.includes('news-article'));

  const ai = runPageArchitect({ list: true, saasArchetype: 'saas-ai-agent' });
  assert(ai.total > 0 && ai.pageIds.length === ai.total);
});
