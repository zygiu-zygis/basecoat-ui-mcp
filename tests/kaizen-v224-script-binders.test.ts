import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server/index.js';
import { runComponentSyntax } from '../src/tools/component-syntax.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

test('v2.2.4 ts SSR HTML builder ignores regex/generics/split tags, expands template attrs, and catches real defects', () => {
  const cleanTs = `
import { TEXT_META } from './ui-classes';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(?<=\\S)/g, '');
}

export async function loadFeed(url: string): Promise<Array<Record<string, string>>> {
  const res = await fetch(url);
  return res.json();
}

export function renderNewsList(items: Array<{ title: string; date: string }>): string {
  const listClass = 'divide-y divide-border';
  return \`
    <section aria-label="Naujienos">
      <div class="\${listClass}">
        \${items
          .map(
            item => \`
              <article class="flex flex-col gap-1 py-3">
                <p class="text-xs text-muted-foreground md:pt-1">\${esc(item.date)}</p>
                <a class="text-sm font-medium text-foreground" href="/zinios/">\${esc(item.title)}</a>
              </article>
            \`,
          )
          .join('')}
      </div>
    </section>
  \`;
}

export function renderMarkdownTable(headerHtml: string, rowsHtml: string): string {
  return '<div class="overflow-x-auto">' + '<table><thead>' + headerHtml + '</thead><tbody>' + rowsHtml + '</tbody></table>' + '</div>';
}
`;
  const cleanRes = runQualityInspector(cleanTs, { environment: 'ts', stylePack: 'mira' });
  assert.equal(cleanRes.score, 100, JSON.stringify(cleanRes));
  assert.equal(cleanRes.grade, 'A');
  assert.equal(cleanRes.valid, true);

  const dirtyTs = `
export function renderBroken(): string {
  return \`<div class="space-y-4 -mx-3"><button class="btn btn-circle">X</button></div>\`;
}
`;
  const dirtyRes = runQualityInspector(dirtyTs, { environment: 'ts', stylePack: 'mira' });
  const rules = new Set([
    ...dirtyRes.syntaxViolations.map(v => v.rule),
    ...dirtyRes.accessibilityOmissions.map(v => v.rule),
  ]);
  assert(rules.has('no-space-xy'), `expected no-space-xy in ${[...rules].join(', ')}`);
  assert(rules.has('spacing-rhythm'), `expected spacing-rhythm in ${[...rules].join(', ')}`);
  assert(rules.has('invalid-basecoat-class'), `expected invalid-basecoat-class in ${[...rules].join(', ')}`);
});

test('v2.2.4 js DOM binder tracks className mutations, selector hooks, and catches invalid classes', () => {
  const cleanJs = `
export function bindForm(root) {
  const stepEl = root.querySelector('.skelbti-step');
  const submitBtn = document.createElement('button');
  submitBtn.className = 'btn';
  const statusEl = document.createElement('span');
  const active = Boolean(stepEl);
  statusEl.className = \`badge \${active ? 'text-foreground' : 'text-muted-foreground'}\`;
  return \`<div class="flex items-center gap-2"><span class="skelbti-step text-sm">1</span></div>\`;
}
`;
  const cleanRes = runQualityInspector(cleanJs, { environment: 'js', stylePack: 'mira' });
  assert.equal(cleanRes.score, 100, JSON.stringify(cleanRes));
  assert.equal(cleanRes.grade, 'A');

  const dirtyJs = `
const card = document.createElement('div');
card.className = 'card space-y-4';
const btn = document.createElement('button');
btn.className = 'btn btn-primary -mx-3';
`;
  const dirtyVal = validateComposition(dirtyJs, { environment: 'js', stylePack: 'mira', checkLegacySyntax: true });
  const rules = new Set(dirtyVal.issues.map(i => i.rule));
  assert(rules.has('legacy-compat-class'), `expected legacy-compat-class in ${[...rules].join(', ')}`);
  assert(rules.has('spacing-rhythm'), `expected spacing-rhythm in ${[...rules].join(', ')}`);
});

test('v2.2.4 project cache indexes exported consts across arbitrary src/lib modules and infers js/ts environments over MCP', async () => {
  const work = mkdtempSync(join(tmpdir(), 'basecoat-v224-'));
  try {
    mkdirSync(join(work, 'src', 'lib'), { recursive: true });
    mkdirSync(join(work, 'src', 'scripts'), { recursive: true });
    mkdirSync(join(work, 'src', 'pages'), { recursive: true });
    writeFileSync(
      join(work, 'src', 'lib', 'internal-cross-links.ts'),
      `export const LINK_ROW_CLASS = 'flex items-center gap-2 text-sm text-muted-foreground';\nexport function renderCrossLink(href: string, label: string): string {\n  return \`<a class="\${LINK_ROW_CLASS}" href="\${href}">\${label}</a>\`;\n}\n`,
    );
    writeFileSync(
      join(work, 'src', 'scripts', 'form-binder.js'),
      `export function initForm(root) {\n  const chip = document.createElement('button');\n  chip.className = 'btn';\n  root.querySelector('.binder-ready');\n}\n`,
    );
    writeFileSync(
      join(work, 'src', 'pages', 'index.astro'),
      `---\nimport { LINK_ROW_CLASS } from '../lib/internal-cross-links';\n---\n<main class="flex flex-col gap-4">\n  <a class={LINK_ROW_CLASS} href="/a">Nuoroda</a>\n</main>\n`,
    );

    const server = createServer(work);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [t1, t2] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(t1), client.connect(t2)]);
    try {
      const res = await client.callTool({
        name: 'basecoat_quality_inspector',
        arguments: {
          projectRoot: work,
          stylePack: 'mira',
          filePaths: [
            'src/lib/internal-cross-links.ts',
            'src/scripts/form-binder.js',
            'src/pages/index.astro',
          ],
        },
      });
      const text = (res.content as Array<{ text: string }>)[0]!.text;
      const parsed = JSON.parse(text) as {
        passedCount: number;
        failedCount: number;
        cleanCount: number;
        problemFiles: unknown[];
      };
      assert.equal(parsed.passedCount, 3, text);
      assert.equal(parsed.failedCount, 0, text);
      assert.equal(parsed.cleanCount, 3, text);
      assert.equal(parsed.problemFiles.length, 0, text);
    } finally {
      await client.close();
      await server.close();
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('v2.2.4 Mira button lg height reports 32px with form-bar h-9 36px note', () => {
  const res = runComponentSyntax({ component: 'button', size: 'lg' }) as {
    sizeHeights?: { mira?: string; vega?: string };
  };
  assert.match(res.sizeHeights?.mira ?? '', /lg:32px/);
  assert.match(res.sizeHeights?.mira ?? '', /form-bar:h-9=36px/);
});

test('HTML in JS strings with escaped quotes and closing tags is audited like plain HTML', () => {
  for (const code of [
    'el.innerHTML = "<div class=\\"card border\\"></div>";',
    'el.innerHTML = \'<div class=\\\'card border\\\'></div>\';',
    'el.innerHTML = `<div class=\\"card border\\"></div>`;',
  ]) {
    const rules = validateComposition(code, { environment: 'js' }).issues.map(issue => issue.rule);
    assert(rules.includes('card-double-border'), code);
  }
  const clean = [
    'a.innerHTML = "<button class=\\"btn\\" data-size=\\"icon\\" aria-label=\\"Close\\">x<\\/button>";',
    'b.innerHTML = \'<p>done<\\/p>\';',
    'c.innerHTML = `<p>done<\\/p>`;',
  ].join('\n');
  assert.deepEqual(validateComposition(clean, { environment: 'js' }).issues.map(issue => issue.rule), []);
});
