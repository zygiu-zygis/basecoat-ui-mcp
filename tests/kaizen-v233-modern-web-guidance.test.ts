// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runCreativeDirector } from '../src/tools/creative-director.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runRulesEnforcer } from '../src/tools/rules-enforcer.js';
import { validateComposition } from '../src/tools/validate.js';

test('v2.3.3 catches all 5 Modern Web Platform traps and scores 100/A when fixed', () => {
  const broken = [
    '<style>',
    '  input:invalid, .textarea:invalid { border-color: var(--destructive); }',
    '</style>',
    '<main class="p-6 flex flex-col gap-6">',
    '  <h1>Modern Web Traps</h1>',
    '  <form id="outer-form">',
    '    <form id="inner-form"><input id="q" class="input" aria-label="Search" /></form>',
    '  </form>',
    '  <section class="accordion" data-state="closed">',
    '    <details name="faq">',
    '      <summary><h3>Question</h3></summary>',
    '      <section>Answer.</section>',
    '    </details>',
    '  </section>',
    '  <dialog id="dlg" class="dialog" role="dialog" aria-modal="true" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed" aria-labelledby="dlg-h">',
    '    <h2 id="dlg-h">Confirm</h2>',
    '    <button type="button" class="btn">Close</button>',
    '  </dialog>',
    '</main>',
    '<script>',
    '  document.getElementById("q").addEventListener("keydown", function (event) {',
    '    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); document.getElementById("outer-form").requestSubmit(); }',
    '  });',
    '</script>',
  ].join('\n');

  const comp = validateComposition(broken, { stylePack: 'vega', environment: 'html', enforceFsm: true });
  const rules = new Set(comp.issues.map(i => i.rule));
  for (const expected of [
    'premature-css-invalid',
    'ime-unsafe-enter-submit',
    'a11y-nested-form',
    'a11y-heading-in-summary',
    'a11y-redundant-dialog-aria',
  ]) {
    assert(rules.has(expected), `expected ${expected} in ${JSON.stringify([...rules])}`);
  }
  assert.equal(comp.valid, false, 'nested <form> must make composition invalid');

  const fixed = [
    '<style>',
    '  input:user-invalid, .textarea:user-invalid { border-color: var(--destructive); }',
    '</style>',
    '<main class="p-6 flex flex-col gap-6">',
    '  <h1>Modern Web Clean</h1>',
    '  <form id="outer-form">',
    '    <input id="q" class="input" aria-label="Search" />',
    '  </form>',
    '  <section class="accordion" data-state="closed">',
    '    <details name="faq">',
    '      <summary>Question</summary>',
    '      <section>Answer.</section>',
    '    </details>',
    '  </section>',
    '  <dialog id="dlg" class="dialog" closedby="any" data-state="closed" data-fsm-recipe="dialog" data-fsm-state="closed" aria-labelledby="dlg-h">',
    '    <h2 id="dlg-h">Confirm</h2>',
    '    <button type="button" class="btn">Close</button>',
    '  </dialog>',
    '  <dialog id="alert-dlg" class="alert-dialog" role="alertdialog" data-state="closed" data-fsm-recipe="alert-dialog" data-fsm-state="closed" aria-labelledby="adlg-h">',
    '    <h2 id="adlg-h">Delete</h2>',
    '    <button type="button" class="btn" data-variant="destructive">Confirm</button>',
    '  </dialog>',
    '</main>',
    '<script>',
    '  document.getElementById("q").addEventListener("keydown", function (event) {',
    '    if (event.key === "Enter" && !event.isComposing && !event.shiftKey) { event.preventDefault(); document.getElementById("outer-form").requestSubmit(); }',
    '  });',
    '</script>',
  ].join('\n');

  const insp = runQualityInspector(fixed, { stylePack: 'vega', environment: 'html', enforceFsm: true });
  assert.equal(insp.score, 100, JSON.stringify(insp));
  assert.equal(insp.summary.errors, 0);
  assert.equal(insp.summary.warnings, 0);
});

test('v2.3.3 rules enforcer exposes 40 rules and detects SEM-03, A11Y-03, FSM-04 within byte budget', () => {
  const all = runRulesEnforcer({ category: 'all' }) as { ruleCount: number };
  assert.equal(all.ruleCount, 40);
  assert(Buffer.byteLength(JSON.stringify(all), 'utf8') <= 1999);

  const imeQuery = runRulesEnforcer({ query: 'isComposing' }) as { rules: Array<{ id: string }> };
  assert(imeQuery.rules.some(r => r.id === 'FSM-04'));

  const closedbyQuery = runRulesEnforcer({ query: 'closedby' }) as { rules: Array<{ id: string }> };
  assert(closedbyQuery.rules.some(r => r.id === 'SEM-03'));

  const audited = runRulesEnforcer({
    code: '<main><form><form></form></form><details><summary><h3>Q</h3></summary></details><script>el.addEventListener("keydown", e => { if (e.key === "Enter") f.submit(); });</script></main>',
  }) as { valid?: boolean; violations?: Array<{ rule: string }> };
  assert.equal(audited.valid, false);
  const violRules = new Set((audited.violations ?? []).map(v => v.rule));
  assert(violRules.has('SEM-03'));
  assert(violRules.has('A11Y-03'));
  assert(violRules.has('FSM-04'));
});

test('v2.3.3 creative director surfaces Modern Web typography and motion guidance within byte budget', () => {
  const typo = runCreativeDirector({ topic: 'typography', stylePack: 'vega' }) as {
    guidance?: { opticalRules?: string };
  };
  assert(Buffer.byteLength(JSON.stringify(typo), 'utf8') <= 1999);
  assert(typo.guidance?.opticalRules?.includes('text-balance'));
  assert(typo.guidance?.opticalRules?.includes('text-box'));

  const motion = runCreativeDirector({ topic: 'motion', stylePack: 'vega' }) as {
    guidance?: { guidance?: string[] };
  };
  assert(Buffer.byteLength(JSON.stringify(motion), 'utf8') <= 1999);
  assert((motion.guidance?.guidance ?? []).some(g => g.includes('interpolate-size') || g.includes('prefers-reduced-motion')));

  const exp = runCreativeDirector({ topic: 'experience', stylePack: 'vega' }) as {
    guidance?: { guidance?: string[] };
  };
  assert(Buffer.byteLength(JSON.stringify(exp), 'utf8') <= 1999);
  assert((exp.guidance?.guidance ?? []).some(g => g.includes('closedby') || g.includes(':user-invalid')));
});
