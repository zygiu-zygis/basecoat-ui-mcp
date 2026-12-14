import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { resultBytes } from '../src/macros/packets.js';
import { handleGetFsmRecipe } from '../src/semantics/tools.js';
import { createServer } from '../src/server/index.js';
import { MAX_DETAIL_BYTES } from '../src/tools/budget.js';

test('v2.2.3 get_fsm_recipe section:"controller" returns all 22 controllers in one packet while preserving recipe filter details', async () => {
  const byLimit32 = await handleGetFsmRecipe({ section: 'controller', limit: 32 });
  assert(resultBytes(byLimit32) <= MAX_DETAIL_BYTES, `packet too large: ${resultBytes(byLimit32)}`);
  const parsed32 = JSON.parse((byLimit32.content[0] as { text: string }).text) as {
    fsmRecipe: { total: number; prerequisite?: string };
    items: Array<{ id: string; js: string | null }>;
    next: string | null;
  };
  assert.equal(parsed32.fsmRecipe.total, 22);
  assert.equal(parsed32.fsmRecipe.prerequisite, 'basecoat-css/basecoat');
  assert.equal(parsed32.items.length, 22);
  assert.equal(parsed32.next, null);
  const tabsCompact = parsed32.items.find(i => i.id === 'tabs');
  assert.equal(tabsCompact?.js, 'basecoat-css/tabs');

  const noLimit = await handleGetFsmRecipe({ section: 'controller' });
  const parsedDefault = JSON.parse((noLimit.content[0] as { text: string }).text) as typeof parsed32;
  assert.equal(parsedDefault.items.length, 22);
  assert.equal(parsedDefault.next, null);

  const single = await handleGetFsmRecipe({ recipe: 'tabs', section: 'controller' });
  assert(resultBytes(single) <= MAX_DETAIL_BYTES);
  const parsedSingle = JSON.parse((single.content[0] as { text: string }).text) as {
    items: Array<{ item: { controllerImport: string | null; scriptSnippet: string | null; usageNote: string } }>;
    next: string | null;
  };
  assert.equal(parsedSingle.next, null);
  assert.equal(parsedSingle.items[0]?.item.controllerImport, 'basecoat-css/tabs');
  assert(parsedSingle.items[0]?.item.scriptSnippet?.includes('basecoat-css/tabs'));
});

test('v2.2.3 basecoat_quality_inspector supports batch snippets with projectRoot CSS discovery', async () => {
  const repoRoot = mkdtempSync(join(tmpdir(), 'basecoat-v223-snippets-'));
  try {
    mkdirSync(join(repoRoot, 'src', 'styles'), { recursive: true });
    writeFileSync(
      join(repoRoot, 'src', 'styles', 'global.css'),
      '.calendar-day-markers { display: flex; gap: 0.25rem; }\n',
      'utf8',
    );

    const server = createServer(repoRoot);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-snippets', version: '2.2.3' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    try {
      const res = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: {
          stylePack: 'mira',
          snippets: [
            { id: 'hero-clean', code: '<div class="calendar-day-markers"><button class="btn" data-variant="outline">Open</button></div>' },
            { id: 'neg-margin', code: '<div class="flex -mx-2 px-2"><span class="badge">Tag</span></div>' },
            '<p class="text-sm text-muted-foreground">Ok</p>',
          ],
        },
      });
      assert.equal(Boolean(res.isError), false);
      const data = JSON.parse((res.content as Array<{ text: string }>)[0]!.text) as {
        batch: boolean;
        total: number;
        cleanCount: number;
        results: Array<{ id: string; score: number; rules: string[] }>;
        problemFiles: Array<{ filePath: string; score: number }>;
      };
      assert.equal(data.batch, true);
      assert.equal(data.total, 3);
      assert.equal(data.cleanCount, 2);
      assert.equal(data.results.length, 3);
      assert.equal(data.results[0]?.id, 'hero-clean');
      assert.equal(data.results[0]?.score, 100);
      assert.equal(data.results[1]?.id, 'neg-margin');
      assert(data.results[1]?.rules.includes('spacing-rhythm'));
      assert.equal(data.results[2]?.id, 'snippet-3');
      assert.equal(data.results[2]?.score, 100);
      assert.equal(data.problemFiles.length, 1);
      assert.equal(data.problemFiles[0]?.filePath, 'neg-margin');
    } finally {
      await client.close();
      await server.close();
    }
  } finally {
    rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('v2.2.3 CLI --call resolves repo projectRoot from CLAUDE_PROJECT_DIR and JSON projectRoot when invoked in /tmp', () => {
  const repoRoot = mkdtempSync(join(tmpdir(), 'basecoat-v223-cli-repo-'));
  const scratchCwd = mkdtempSync(join(tmpdir(), 'basecoat-v223-cli-scratch-'));
  try {
    mkdirSync(join(repoRoot, 'src', 'styles'), { recursive: true });
    writeFileSync(
      join(repoRoot, 'src', 'styles', 'global.css'),
      '.calendar-day-markers { display: inline-flex; }\n',
      'utf8',
    );
    const stdioJs = resolve('dist/server/stdio.js');

    const viaEnv = execFileSync(
      process.execPath,
      [stdioJs, '--call', 'basecoat_quality_inspector', JSON.stringify({ code: '<div class="calendar-day-markers"></div>', stylePack: 'mira' })],
      { cwd: scratchCwd, env: { ...process.env, CLAUDE_PROJECT_DIR: repoRoot }, encoding: 'utf8' },
    );
    const parsedEnv = JSON.parse(viaEnv) as { score: number; syntaxViolations: Array<{ rule: string }> };
    assert.equal(parsedEnv.score, 100, viaEnv);
    assert.equal(parsedEnv.syntaxViolations.length, 0);

    const viaJsonArg = execFileSync(
      process.execPath,
      [stdioJs, '--call', 'basecoat_quality_inspector', JSON.stringify({ code: '<div class="calendar-day-markers"></div>', stylePack: 'mira', projectRoot: repoRoot })],
      { cwd: scratchCwd, env: { ...process.env, CLAUDE_PROJECT_DIR: '' }, encoding: 'utf8' },
    );
    const parsedArg = JSON.parse(viaJsonArg) as { score: number; syntaxViolations: Array<{ rule: string }> };
    assert.equal(parsedArg.score, 100, viaJsonArg);
    assert.equal(parsedArg.syntaxViolations.length, 0);
  } finally {
    rmSync(repoRoot, { recursive: true, force: true });
    rmSync(scratchCwd, { recursive: true, force: true });
  }
});
