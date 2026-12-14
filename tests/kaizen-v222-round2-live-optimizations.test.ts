import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runComposeStack } from '../src/tools/compose-stack.js';
import { parseHtmlWithDiagnostics } from '../src/tools/html.js';
import { QUALITY_INSPECTOR_MAX_BYTES, qualityInspectorInputShape, runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';
import { z } from 'zod';

test('v2.2.2 basecoat_compose_stack accepts singular stack alias and promotes shell-stacks IDs to shellId', () => {
  const bySingular = runComposeStack({ stack: 'editorial-portal-shell' });
  assert.equal(bySingular.shellId, 'editorial-portal-shell');
  assert(!bySingular.html.includes('data-slot="sidebar-host"') || !bySingular.html.includes('sidebar-01'));

  const byArray = runComposeStack({ stacks: ['editorial-portal-shell'] });
  assert.equal(byArray.shellId, 'editorial-portal-shell');

  const contentStack = runComposeStack({ stack: 'kpi-4-col' });
  assert.equal(contentStack.shellId, 'sidebar-01');
  assert(contentStack.appliedStacks.includes('kpi-4-col'));
});

test('v2.2.2 inspects multiline Astro frontmatter ternary consts without merging mutually exclusive branches', () => {
  const astro = [
    '---',
    'const isRow = true;',
    'const articleClass = isRow',
    '  ? "group/event border-t border-border min-w-0"',
    '  : "group/event card min-w-0 gap-0 py-0";',
    'const rowClass = isRow',
    '  ? "flex items-start justify-between gap-4 -mx-2 px-2 py-4"',
    '  : "flex items-start justify-between gap-4 p-4";',
    '---',
    '<article class={articleClass}>',
    '  <div class={rowClass}>Row content</div>',
    '</article>',
  ].join('\n');

  const res = runQualityInspector(astro, { environment: 'astro', stylePack: 'mira' });
  const rules = res.syntaxViolations.map(v => v.rule);
  assert(rules.includes('spacing-rhythm'), `expected spacing-rhythm for -mx-2 in ternary branch: ${JSON.stringify(res)}`);
  assert(!rules.includes('card-double-border'), `must NOT merge branch 0 border-t with branch 1 card: ${JSON.stringify(res)}`);
  assert.equal(res.summary.errors, 0);
});

test('v2.2.2 inspects Astro class:list arrays cleanly without triggering false everything-centered on conditional text-center', () => {
  const pageHeader = [
    '---',
    'const isCentered = false;',
    'const descCls = isCentered ? "mx-auto max-w-prose text-sm" : "max-w-prose text-sm";',
    '---',
    '<header class:list={["flex flex-col gap-2", isCentered && "text-center"]}>',
    '  <h1 class:list={["text-2xl font-semibold"]}>Title</h1>',
    '  <p class:list={[descCls]}>Subtitle</p>',
    '</header>',
  ].join('\n');

  const clean = runQualityInspector(pageHeader, { environment: 'astro', stylePack: 'mira' });
  assert.equal(clean.score, 100, JSON.stringify(clean));
  assert.equal(clean.summary.errors, 0);
  assert.equal(clean.summary.warnings, 0);

  const badList = '<div class:list={["btn", isBad && "-mt-12", { "card max-w-prose": isCard }]}>Item</div>';
  const badParsed = parseHtmlWithDiagnostics(badList);
  assert((badParsed.nodes[0]!.classBranches?.length ?? 0) >= 2);
  const badRes = runQualityInspector(badList, { environment: 'astro', stylePack: 'mira' });
  const badRules = new Set(badRes.syntaxViolations.map(v => v.rule));
  assert(badRules.has('spacing-rhythm'), `expected spacing-rhythm on -mt-12 in class:list: ${JSON.stringify(badRes)}`);
  assert(badRules.has('card-max-w-prose'), `expected card-max-w-prose in class:list object: ${JSON.stringify(badRes)}`);
});

test('v2.2.2 spacing-rhythm ignores non-spacing identifier tokens and allows 1000-file batches', () => {
  const comp = validateComposition('<div class="my-search my-feature pt-br flex gap-2"></div>', { stylePack: 'mira' });
  assert.equal(
    comp.issues.filter(i => i.rule === 'spacing-rhythm').length,
    0,
    `unexpected spacing-rhythm on non-spacing identifiers: ${JSON.stringify(comp.issues)}`,
  );

  const schema = z.strictObject(qualityInspectorInputShape);
  const parsed = schema.safeParse({
    files: Array.from({ length: 250 }, (_, idx) => ({
      filePath: `File${idx}.astro`,
      code: '<div class="p-4">ok</div>',
    })),
  });
  assert.equal(parsed.success, true, 'batch files limit should allow > 200 items up to 1000');
  assert(QUALITY_INSPECTOR_MAX_BYTES >= 524_288);
});
