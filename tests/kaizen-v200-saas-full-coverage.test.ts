// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { registry } from '../src/registry/index.js';
import { MAX_DETAIL_BYTES, responseBytes } from '../src/tools/budget.js';
import { runComposeStack, stacksCatalog } from '../src/tools/compose-stack.js';
import { runPageArchitect, pageBlueprintsCatalog } from '../src/tools/page-architect.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('v2.0.0 achieves 71/71 Basecoat component coverage across stacks and page blueprints', () => {
  const all71 = new Set(registry.index.map(c => c.id));
  assert.equal(all71.size, 71);

  const stackCovered = new Set(stacksCatalog.stacks.flatMap(s => s.components));
  const missingStacks = [...all71].filter(id => !stackCovered.has(id));
  assert.deepEqual(missingStacks, [], `Missing from component-stacks.json: ${missingStacks.join(', ')}`);

  const blueprintCovered = new Set(
    Object.values(pageBlueprintsCatalog.pages).flatMap(p => p.suggested_component_ids ?? []),
  );
  const missingBlueprints = [...all71].filter(id => !blueprintCovered.has(id));
  assert.deepEqual(missingBlueprints, [], `Missing from page-architectures.json: ${missingBlueprints.join(', ')}`);
  assert.equal(stacksCatalog.categories.length, 9);
  assert(stacksCatalog.totalStacks >= 62);
});

test('v2.0.0 composes all new SaaS, AI-agent, and editorial shells and stacks cleanly', () => {
  const pairs: Array<{ shellId: string; stacks: string[] }> = [
    { shellId: 'saas-multi-tenant-shell', stacks: ['billing', 'rbac', 'webhooks'] },
    { shellId: 'ai-agent-studio-shell', stacks: ['agent', 'trace', 'composer', 'questionnaire'] },
    { shellId: 'saas-settings-billing-shell', stacks: ['preferences', 'onboarding'] },
    { shellId: 'saas-inbox-triage-shell', stacks: ['toolbar', 'audit', 'calendar'] },
    { shellId: 'editorial-portal-shell', stacks: ['calendar'] },
  ];
  for (const pair of pairs) {
    const out = runComposeStack({ ...pair, includeController: true });
    assert.equal(out.shellId, pair.shellId);
    const report = validateComposition(out.html, { enforceFsm: true });
    const errors = report.issues.filter(i => i.severity === 'error');
    assert.deepEqual(errors, [], `Errors in ${pair.shellId}: ${JSON.stringify(errors)}`);
  }
});

test('v2.0.0 page architect emits tailored SaaS sub-archetypes within byte budget', () => {
  const cases: Array<[string, string, string]> = [
    ['ai-chat-workspace', 'saas-ai-agent', 'message-scroller'],
    ['analytics-dashboard', 'saas-analytics', 'data-slot="kpi"'],
    ['admin-data-table', 'saas-data-crud', 'data-slot="table"'],
    ['api-key-management', 'saas-settings-billing', 'field-group'],
    ['support-ticket-queue', 'saas-split-inbox', 'resizable'],
  ];
  for (const [pageId, expectedArch, expectedSnippet] of cases) {
    const res = runPageArchitect({ pageId, density: 'compact' });
    assert.equal(res.matched, true);
    assert.equal(res.saasArchetype, expectedArch);
    assert(res.scaffoldHtml.includes(expectedSnippet), `${pageId} missing ${expectedSnippet}`);
    assert(responseBytes(res) <= MAX_DETAIL_BYTES, `${pageId} exceeded ${MAX_DETAIL_BYTES}`);
  }
});

test('v2.0.0 fixes dynamic attributes, sRGB alpha contrast, CSS vars, Astro exemptions, layout/TS hooks, and 512 KiB inspector limit', async () => {
  const astroComp = `---
const { url, altText, panelId } = Astro.props;
async function loadMore() { return fetch('/api/more'); }
---
<section class="card p-4 flex flex-col gap-2">
  <img src={url} alt={altText} class="rounded-md" />
  <button type="button" class="btn" aria-expanded="false" aria-controls={panelId} data-state="default">Toggle</button>
  <div id="panel-target" class="hidden bg-black/70 text-white border-[var(--tooltip-border)] p-2">Info</div>
</section>
<style>
  button { color: inherit; }
</style>`;
  const astroInspect = runQualityInspector(astroComp, { environment: 'astro', stylePack: 'mira' });
  assert.equal(astroInspect.summary.errors, 0, JSON.stringify(astroInspect.syntaxViolations));
  assert.equal(astroInspect.summary.warnings, 0, JSON.stringify(astroInspect.accessibilityOmissions));
  assert.equal(astroInspect.score, 100);
  assert.equal(astroInspect.grade, 'A');

  // Strict non-Astro HTML still flags raw runtime fetch() and unlayered element reset
  const rawHtml = `<script>fetch('/api/data');</script><style>button { color: red; }</style><main><p>Hi</p></main>`;
  const rawReport = validateComposition(rawHtml);
  assert(rawReport.issues.some(i => i.rule === 'runtime-network'));
  assert(rawReport.issues.some(i => i.rule === 'unlayered-css-reset'));

  // Discover layout <style> (.table-wrap) + TS DOM hook (.calendar-day-panel) from projectRoot
  const tempRoot = await mkdtemp(join(tmpdir(), 'basecoat-v2-hooks-'));
  try {
    await mkdir(join(tempRoot, 'src', 'layouts'), { recursive: true });
    await mkdir(join(tempRoot, 'src', 'lib'), { recursive: true });
    await writeFile(join(tempRoot, 'src', 'layouts', 'AppLayout.astro'), '---\n---\n<slot /><style>.table-wrap { overflow-x: auto; }</style>');
    await writeFile(join(tempRoot, 'src', 'lib', 'cal.ts'), 'export const p = document.querySelectorAll(".calendar-day-panel");');
    const pageHtml = `<main><div class="table-wrap"><table class="table"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div><div class="calendar-day-panel card p-4">14</div></main>`;
    const hookReport = runQualityInspector(pageHtml, { projectRoot: tempRoot, stylePack: 'mira' });
    assert.equal(hookReport.summary.errors, 0, JSON.stringify(hookReport.syntaxViolations));
    assert.equal(hookReport.summary.warnings, 0, JSON.stringify(hookReport.accessibilityOmissions));
    assert.equal(hookReport.score, 100);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }

  // Quality inspector supports > 262 KiB up to 512 KiB (validateComposition stays 256 KiB)
  const bigHtml = '<main class="p-4 flex flex-col gap-2">' + '<p class="text-sm text-foreground">Rokiškis portalas</p>'.repeat(6500) + '</main>';
  assert(Buffer.byteLength(bigHtml, 'utf8') > 262_144);
  assert(Buffer.byteLength(bigHtml, 'utf8') < 524_288);
  assert.equal(validateComposition(bigHtml).issues.some(i => i.rule === 'input-size'), true);
  const bigInspected = runQualityInspector(bigHtml, { stylePack: 'mira' });
  assert.equal(bigInspected.summary.errors, 0);
  assert.equal(bigInspected.score, 100);

  // Dynamic button variant/size expressions stay clean (no button-variant/button-size false errors)
  const dynBtnHtml = `<button type="button" class="btn" data-variant={active ? 'primary' : 'outline'} data-size={compact ? 'sm' : 'default'}>Filter</button>`;
  const dynBtnReport = validateComposition(dynBtnHtml);
  assert.equal(dynBtnReport.issues.some(i => i.rule === 'button-variant' || i.rule === 'button-size'), false);

  // Confirm package.json version matches
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  assert.match(pkg.version, /^2\.\d+\.\d+$/);
});
