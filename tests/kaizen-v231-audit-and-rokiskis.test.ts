// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registry } from '../src/registry/index.js';
import { createServer } from '../src/server/index.js';
import { runComponentSyntax } from '../src/tools/component-syntax.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runSetupConfig } from '../src/tools/setup-config.js';
import { validateComposition } from '../src/tools/validate.js';

test('v2.3.1 filePath and filePaths reject symlink escapes and directories while supporting symlinked project roots', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'basecoat-sec-'));
  const realRoot = join(temp, 'real-project');
  const linkedRoot = join(temp, 'linked-project');
  const outsideFile = join(temp, 'outside.astro');
  await mkdir(join(realRoot, 'src'), { recursive: true });
  await mkdir(join(realRoot, 'subdir'), { recursive: true });
  await writeFile(outsideFile, '<main class="p-4"><h1>Secret</h1></main>', 'utf8');
  await writeFile(join(realRoot, 'src', 'Page.astro'), '<main class="p-4"><h1>Safe</h1></main>', 'utf8');
  await symlink(outsideFile, join(realRoot, 'src', 'escape.astro'));
  await symlink(realRoot, linkedRoot);

  const server = createServer(linkedRoot);
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'v231-security-test', version: '1.0.0' });
  await server.connect(st);
  await client.connect(ct);
  try {
    const symlinkRead = await client.callTool({
      name: 'validate_composition',
      arguments: { filePath: 'src/escape.astro' },
    });
    assert.equal(symlinkRead.isError, true);
    assert.match(JSON.stringify(symlinkRead), /Symlink files are not followed/);

    const batchSymlinkRead = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePaths: ['src/escape.astro'] },
    });
    assert.equal(batchSymlinkRead.isError, true);
    assert.match(JSON.stringify(batchSymlinkRead), /Symlink files are not followed/);

    const dirRead = await client.callTool({
      name: 'validate_composition',
      arguments: { filePath: 'subdir' },
    });
    assert.equal(dirRead.isError, true);
    assert.match(JSON.stringify(dirRead), /not a regular file/);

    const validSymlinkRootSingle = await client.callTool({
      name: 'validate_composition',
      arguments: { filePath: 'src/Page.astro' },
    });
    assert.notEqual(validSymlinkRootSingle.isError, true);

    const validSymlinkRootBatch = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePaths: ['src/Page.astro'], stylePack: 'mira' },
    });
    assert.notEqual(validSymlinkRootBatch.isError, true);
    const parsed = JSON.parse(((validSymlinkRootBatch.content as Array<{ text: string }>)[0]!).text) as {
      passedCount: number;
      failedCount: number;
    };
    assert.equal(parsed.passedCount, 1);
    assert.equal(parsed.failedCount, 0);
  } finally {
    await client.close();
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
});

test('v2.3.1 JS/TS SSR HTML builders resolve dynamic <${tag}>...</${tag}> without html-parser-invalid-tag-name', () => {
  const tsSource = [
    'export function renderDay(dayKey: string, id: string, label: string): string {',
    '  const tag = dayKey ? "time" : "span";',
    '  return `<li class="min-w-0"><${tag} id="${id}"${dayKey ? ` datetime="${dayKey}"` : ""} class="text-sm font-medium">${label}</${tag}></li>`;',
    '}',
  ].join('\n');
  const report = runQualityInspector(tsSource, { environment: 'ts', stylePack: 'mira' });
  assert.equal(report.score, 100, `expected score 100, got ${JSON.stringify(report)}`);
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.warnings, 0);
});

test('v2.3.1 all 71 components self-audit 100/100 under Mira with authentic hover-card/calendar and granular CSS deps', () => {
  for (const { id } of registry.index) {
    const syn = runComponentSyntax({ component: id, environment: 'html' });
    const audit = runQualityInspector(syn.markup, { stylePack: 'mira' });
    assert.equal(audit.score, 100, `${id} self-audit score ${audit.score}: ${JSON.stringify(audit)}`);
    assert.equal(audit.summary.errors, 0, `${id} errors: ${JSON.stringify(audit.syntaxViolations)}`);
    assert.equal(audit.summary.warnings, 0, `${id} warnings: ${JSON.stringify(audit.syntaxViolations)}`);
  }

  const hoverCard = runComponentSyntax({ component: 'hover-card', environment: 'astro' });
  assert(hoverCard.markup.includes('class="hover-card"'));
  assert(hoverCard.markup.includes('data-popover'));
  assert(hoverCard.dependencies.css.includes('basecoat-css/components/popover.css'));
  assert(hoverCard.dependencies.css.includes('basecoat-css/components/hover-card.css'));

  const calendar = runComponentSyntax({ component: 'calendar', environment: 'html' });
  assert(calendar.markup.includes('class="calendar'));
  assert(calendar.dependencies.css.includes('basecoat-css/components/calendar.css'));
});

test('v2.3.1 setup_config omits non-existent alert-dialog/spinner CSS and includes popover/dialog co-deps', () => {
  const cfg = runSetupConfig({
    framework: 'astro',
    stylePack: 'mira',
    components: ['alert-dialog', 'spinner', 'hover-card', 'dropdown-menu'],
  });
  assert(!cfg.cssImports.includes('alert-dialog.css'));
  assert(!cfg.cssImports.includes('spinner.css'));
  assert(cfg.cssImports.includes('@import "basecoat-css/components/dialog.css";'));
  assert(cfg.cssImports.includes('@import "basecoat-css/components/popover.css";'));
  assert(cfg.cssImports.includes('@import "basecoat-css/components/hover-card.css";'));
  assert(cfg.cssImports.includes('@import "basecoat-css/components/dropdown-menu.css";'));
});

test('v2.3.1 spacing-rhythm allows 8px-aligned column offsets like pl-20 while preserving negative/gap warnings', () => {
  const okOffset = validateComposition('<div class="pb-6 pt-2 sm:pl-20"><p>Content</p></div>', { stylePack: 'mira' });
  assert.equal(okOffset.issues.filter(i => i.rule === 'spacing-rhythm').length, 0);

  const stillFlaggedMira = validateComposition('<div class="-ml-2"><p>Bad</p></div>', { stylePack: 'mira' });
  assert.equal(stillFlaggedMira.issues.filter(i => i.rule === 'spacing-rhythm').length, 1);

  const stillFlaggedVega = validateComposition('<div class="-ml-2 gap-3"><p>Bad</p></div>', { stylePack: 'vega' });
  assert.equal(stillFlaggedVega.issues.filter(i => i.rule === 'spacing-rhythm').length, 2);
});
