// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
// Hostile inputs must not stall the single-threaded stdio server. The limit is
// generous on purpose: many quadratic scans took tens of seconds. "flat" is only a smoke check.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { discoverProjectCssClasses, validateComposition, type ValidationOptions } from '../src/tools/validate.js';

const LIMIT_MS = 3000;
// CPU time, not wall time: a loaded machine must not turn these red.
const cpuMs = (since?: NodeJS.CpuUsage) => {
  const { user, system } = process.cpuUsage(since);
  return (user + system) / 1000;
};
const fill = (unit: string, bytes = 261_000) => unit.repeat(Math.floor(bytes / unit.length));

function assertFast(code: string, options: ValidationOptions = {}) {
  const started = process.cpuUsage();
  const report = validateComposition(code, options);
  const elapsed = cpuMs(started);
  assert(!report.issues.some(issue => issue.rule === 'input-size'), 'input must stay under the cap');
  assert(elapsed < LIMIT_MS, `took ${Math.round(elapsed)} ms`);
  return report;
}

describe('hostile input timing', () => {
  const styles = { 'no braces': 'a', 'unclosed rules': 'a{', 'unclosed :root': ':root{', 'unclosed @layer': '@layer a{', 'bare @layer': '@layer ' };
  for (const [name, unit] of Object.entries(styles)) {
    it(`audits a <style> block with ${name}`, () => {
      assertFast(`<style>${fill(unit)}</style>`);
    });
  }

  for (const tag of ['link', 'meta', 'base']) {
    it(`audits repeated unclosed <${tag} openers`, () => {
      assertFast(fill(`<${tag} `));
    });
  }

  for (const [name, unit] of Object.entries({ flat: '<div>x</div>\n', nested: '<div>', headings: '<h1>' })) {
    it(`audits many ${name} elements`, () => {
      assertFast(fill(unit));
    });
  }

  const openers: Record<string, string> = {
    'PHP openers in a tag': `<div ${fill('<?= ')}>`,
    'PHP blocks with an open string': `<div ${fill('<?= \\" ?>')}>`,
    'open comments after a component': `<Br></Br>${fill('<!--')}`,
    'comment openers in braces': `<div data-x={${fill('/* ')}}>`,
    'line comments in braces': `<div data-x={${fill('// ')}}>`,
    'HTML comment openers': fill('<!-- '),
    'Astro comment openers': `---\n---\n${fill('{/* ')}`,
    'Astro comment openers with a late closer': `---\n---\n${fill('{/*')}*/ }`,
  };
  for (const [name, code] of Object.entries(openers)) {
    it(`audits repeated ${name}`, () => {
      assertFast(code);
    });
  }

  it('audits a large KPI-sized text run', () => {
    assertFast(`<p class="text-2xl">1${' '.repeat(65_536)}x</p>`, { checkLegacySyntax: true });
  });

  it('scans unclosed <style openers in project .astro files quickly and keeps openers containing "<"', () => {
    const root = mkdtempSync(join(tmpdir(), 'basecoat-hostile-'));
    try {
      mkdirSync(join(root, 'src/pages'), { recursive: true });
      writeFileSync(join(root, 'src/pages/hostile.astro'), fill('<style ', 262_000));
      writeFileSync(
        join(root, 'src/pages/ok.astro'),
        '<style define:vars={{ wide: a < b }}>.hostile-found { color: red; }</style>\n',
      );
      const started = process.cpuUsage();
      const classes = discoverProjectCssClasses(root);
      const elapsed = cpuMs(started);
      assert(elapsed < LIMIT_MS, `took ${Math.round(elapsed)} ms`);
      assert(classes.has('hostile-found'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
