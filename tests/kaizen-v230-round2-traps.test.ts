import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runRulesEnforcer } from '../src/tools/rules-enforcer.js';
import { validateComposition } from '../src/tools/validate.js';

test('v2.3.0 detects all 6 Round-2 static layout and accessibility traps and accepts valid fixes', () => {
  const broken = `
<main class="flex flex-col gap-6">
  <section id="section-news" class="hidden flex-col gap-6">
    <p>Panel</p>
  </section>
  <form action="/filter" class="flex items-center gap-2">
    <label for="f" title="Privaloma">Filtras</label>
    <select id="f" class="select h-9" data-state="default" onchange="this.form.submit()"><option>Visi</option></select>
    <button type="submit" class="btn" data-variant="outline" data-size="lg">Filtruoti</button>
  </form>
  <div class="flex flex-row flex-wrap gap-2" role="group">
    <a href="/a" class="btn touch-target-44" data-variant="outline" data-size="sm">A</a>
  </div>
  <article class="relative">
    <h3><span>Antraste</span><a href="/zinios/a" class="after:absolute after:inset-0 rounded-sm focus-ring" aria-label="Antraste"></a></h3>
  </article>
  <div role="listbox" aria-label="Adresai">
    <button type="button">Rokiskis</button>
  </div>
</main>
`;
  const val = validateComposition(broken, { stylePack: 'mira', environment: 'astro', checkLegacySyntax: true });
  const rules = new Set(val.issues.map(i => i.rule));
  for (const expected of [
    'hidden-display-conflict',
    'a11y-label-title-only-hint',
    'a11y-select-onchange-submit',
    'inline-control-height-mismatch',
    'a11y-touch-target-wrap-overlap',
    'a11y-empty-stretched-link',
    'a11y-listbox-missing-options',
  ]) {
    assert(rules.has(expected), `expected ${expected} in ${JSON.stringify([...rules])}`);
  }

  const fixed = `
<main class="flex flex-col gap-6">
  <section id="section-news" class="hidden flex flex-col gap-6">
    <p>Panel</p>
  </section>
  <div class="fixed hidden flex-col" role="tooltip" hidden><span>Tip</span></div>
  <form action="/filter" class="flex items-center gap-2">
    <label for="f">Filtras</label>
    <p id="f-help" class="text-xs text-muted-foreground">Privaloma</p>
    <select id="f" class="select h-9" data-state="default" aria-describedby="f-help"><option>Visi</option></select>
    <button type="submit" class="btn h-9" data-variant="outline">Filtruoti</button>
  </form>
  <form action="/chips" class="flex items-center gap-2">
    <select class="select h-8" data-state="default" aria-label="Greitas filtras"><option>Visi</option></select>
    <button type="submit" class="btn" data-variant="outline" data-size="lg">Taikyti</button>
  </form>
  <div class="flex flex-row flex-wrap gap-2" role="group">
    <a href="/a" class="btn touch-target-44 h-8" data-variant="outline" data-size="lg">A</a>
  </div>
  <article class="relative">
    <h3><a href="/zinios/a" class="after:absolute after:inset-0 rounded-sm focus-ring">Antraste</a></h3>
  </article>
  <div role="status">
    <button type="button" class="btn" data-variant="ghost">Rokiskis</button>
  </div>
</main>
`;
  const fixedRes = runQualityInspector(fixed, { stylePack: 'mira', environment: 'astro' });
  assert.equal(fixedRes.score, 100, JSON.stringify(fixedRes));
  assert.equal(fixedRes.grade, 'A');
});

test('v2.3.0 parses XML/CDATA feeds, quotes inside text interpolations, and technical arrows cleanly', () => {
  const rssTs = `
// Protocol http↔https rewrite note
export function renderRss(items: Array<{ title: string }>): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;');
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>' +
    items.map(item => \`<item><title><![CDATA[\${esc(item.title || "")}]]></title></item>\`).join('') +
    '</channel></rss>';
}
export function renderDynamicAnchor(url: string, label: string): string {
  return \`<article class="relative"><a href="\${url}" class="after:absolute after:inset-0 focus-ring">\${label || "Read"}</a></article>\`;
}
`;
  const insp = runQualityInspector(rssTs, { environment: 'ts', stylePack: 'mira' });
  assert.equal(insp.score, 100, JSON.stringify(insp));
  const enforcer = runRulesEnforcer({ code: rssTs, environment: 'ts' }) as { valid?: boolean; ruleCount: number };
  assert.equal(enforcer.valid, true);
  assert(enforcer.ruleCount >= 36);
});

test('v2.3.0 discovers component <style> classes across components/ and supports CLI --inspect --include-scripts', () => {
  const work = mkdtempSync(join(tmpdir(), 'basecoat-v230-'));
  try {
    mkdirSync(join(work, 'src', 'components', 'ui'), { recursive: true });
    mkdirSync(join(work, 'src', 'scripts'), { recursive: true });
    writeFileSync(
      join(work, 'src', 'components', 'ui', 'Calendar.astro'),
      `<div class="calendar-day-selected"><span class="calendar-dot"></span></div>\n<style>.calendar-day-selected { outline: 1px solid var(--ring); } .calendar-dot { width: 8px; }</style>\n`,
    );
    writeFileSync(
      join(work, 'src', 'scripts', 'calendar-binder.js'),
      `export function initCal(el) {\n  const pill = document.createElement('button');\n  pill.className = 'btn';\n  return '<div class="calendar-dot"></div>';\n}\n`,
    );

    const snippetRes = runQualityInspector(`<div class="calendar-day-selected"><span class="calendar-dot"></span></div>`, {
      projectRoot: work,
      stylePack: 'mira',
    });
    assert.equal(snippetRes.score, 100, JSON.stringify(snippetRes));

    const cliOut = execFileSync(
      'node',
      [
        resolve('dist/server/stdio.js'),
        '--project-root',
        work,
        '--inspect',
        join(work, 'src'),
        '--include-scripts',
        '--style-pack',
        'mira',
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(cliOut) as { total: number; passedCount: number; failedCount: number; cleanCount: number };
    assert.equal(parsed.total, 2, cliOut);
    assert.equal(parsed.passedCount, 2, cliOut);
    assert.equal(parsed.failedCount, 0, cliOut);
    assert.equal(parsed.cleanCount, 2, cliOut);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
