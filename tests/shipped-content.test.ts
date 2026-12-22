// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
// The stacks and skill examples we ship must pass the auditor we ship.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { registry } from '../src/registry/index.js';
import { runComposeStack, stacksCatalog } from '../src/tools/compose-stack.js';
import { DEFAULT_STAGE_MAX_BYTES } from '../src/tools/budget.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { validateComposition } from '../src/tools/validate.js';

const CONTENT_RULES = new Set([
  'a11y-input-label',
  'a11y-landmark-label',
  'btn-icon-data-attribute',
  'icon-data-attribute-no-size',
]);

const skillsDir = fileURLToPath(new URL('../skills/', import.meta.url));
const skillDocs = (readdirSync(skillsDir, { recursive: true }) as string[])
  .filter(file => file.endsWith('.md'))
  .map(file => ({ file: file.replaceAll('\\', '/'), text: readFileSync(skillsDir + file, 'utf8') }));

// A wrong example sits under an "Anti-Pattern" heading or carries an "<!-- Anti-Pattern" comment.
const htmlBlocks = skillDocs.flatMap(({ file, text }) => {
  const blocks: { file: string; code: string }[] = [];
  let heading = '';
  for (const [, title, lang, code] of text.matchAll(/^(#{1,6} .*)$|^[ \t]*```(\w*)[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm)) {
    if (title) heading = title;
    else if (lang === 'html' && !/anti-pattern/i.test(heading) && !code!.includes('<!-- Anti-Pattern')) {
      blocks.push({ file, code: code! });
    }
  }
  return blocks;
});

// The auditor ignores a bare unknown component class (switch, checkbox, separator), so check tokens here.
// The extra names are what validate.ts accepts beyond the upstream list but does not export.
const KNOWN_CLASSES = new Set([
  ...registry.upstream.css_classes,
  'data-table', 'direction', 'field-description', 'field-error', 'field-group', 'field-label', 'field-legend',
  'message-scroller', 'toggle', 'toggle-group',
]);
const COMPONENT_IDS = registry.index.map(component => component.id);
const unknownComponentClasses = (code: string) =>
  [...code.matchAll(/\bclass="([^"]*)"/g)]
    .flatMap(match => match[1]!.split(/\s+/))
    .filter(token => !KNOWN_CLASSES.has(token) && !/^(?:table-(?:auto|fixed)|select-(?:none|all|text|auto))$/.test(token))
    .filter(token => COMPONENT_IDS.some(id => token === id || token.startsWith(`${id}-`)));

describe('shipped component stacks', () => {
  it('has no errors, unlabelled landmarks or inputs, or unmarked button icons', () => {
    const found = new Set<string>();
    for (const stack of stacksCatalog.stacks) {
      const shell = stack.category === 'shell-stacks';
      const composed = runComposeStack({
        shellId: shell ? stack.id : 'sidebar-07',
        stacks: shell ? undefined : [stack.id],
        includeController: true,
      }).html;
      for (const issue of validateComposition(composed).issues) {
        if (issue.severity === 'error') found.add(`${stack.id} composed ${issue.rule}`);
      }
      // The shipped spacing is compact; at the default density its warnings crowd the others out of the issue cap.
      const own = validateComposition(stack.html, { densityProfile: 'compact' });
      assert.equal(own.truncated, false, `${stack.id} has too many issues to audit in one pass`);
      const inspected = runQualityInspector(stack.html, { densityProfile: 'compact' });
      if (inspected.summary.errors > 0) found.add(`${stack.id} inspector errors`);
      assert(inspected.summary.warnings === 0 || inspected.syntaxViolations.length + inspected.ariaOmissions.length > 0);
      for (const issue of [...own.issues, ...inspected.syntaxViolations]) {
        if (issue.severity === 'error' || CONTENT_RULES.has(issue.rule)) found.add(`${stack.id} ${issue.rule}`);
      }
    }
    assert.deepEqual([...found], []);
  });

  it('composes every shell with one stack of each kind inside the byte budget', () => {
    for (const { id, category } of stacksCatalog.stacks) {
      if (category !== 'shell-stacks') continue;
      const out = runComposeStack({
        shellId: id,
        headerId: 'breadcrumb-command-header',
        stacks: ['kpi', 'chart', 'table', 'form', 'overlay'],
        includeController: true,
        density: 'comfortable',
        title: 'T'.repeat(120),
      });
      const bytes = Buffer.byteLength(JSON.stringify(out));
      assert(bytes <= DEFAULT_STAGE_MAX_BYTES, `${id}: ${bytes} B`);
    }
  });

  it('keeps hover-revealed controls visible on keyboard focus', () => {
    let found = 0;
    for (const stack of stacksCatalog.stacks) {
      for (const [, classes] of stack.html.matchAll(/class="([^"]*)"/g)) {
        const names = classes!.split(/\s+/);
        if (!names.includes('opacity-0') || !names.includes('group-hover:opacity-100')) continue;
        found++;
        assert(names.includes('focus-visible:opacity-100'), `${stack.id}: ${classes}`);
      }
    }
    assert(found > 0, 'the catalog has no hover-revealed control to check');
  });
});

describe('shipped rule files', () => {
  it('give FSM contracts that pass the auditor', () => {
    for (const file of ['.claude/rules/basecoat.md', 'templates/cursor/basecoat-designer.mdc']) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      const contracts = [...text.matchAll(/^- `[\w-]+`[^:]*: `(<[^`]*\bdata-fsm-recipe=[^`]*>)`/gm)].map(match => match[1]!);
      assert(contracts.length >= 3, `${file}: only ${contracts.length} contracts found`);
      for (const contract of contracts) assert.match(contract, /\bdata-fsm-state="/, `${file}: ${contract}`);
    }
  });
});

describe('shipped skill examples', () => {
  it('passes the auditor in every html block that is not marked as wrong', () => {
    assert(htmlBlocks.length >= 140, `only ${htmlBlocks.length} blocks found`);
    const found: string[] = [];
    for (const { file, code } of htmlBlocks) {
      for (const issue of validateComposition(code).issues) {
        if (issue.severity === 'error') found.push(`${file} ${issue.rule}`);
      }
      if (/\bspace-[xy]-/.test(code)) found.push(`${file} no-space-xy`);
      for (const token of unknownComponentClasses(code)) found.push(`${file} unknown class ${token}`);
    }
    assert.deepEqual([...new Set(found)], []);
  });

  it('uses the data-popover and data-tooltip hooks the runtime styles', () => {
    const hooks = { popover: 'data-popover', 'dropdown-menu': 'data-popover', combobox: 'data-popover', tooltip: 'data-tooltip' };
    for (const [id, hook] of Object.entries(hooks)) {
      const blocks = htmlBlocks.filter(block => block.file === `basecoat/components/${id}.md`);
      assert(blocks.length > 0, `${id} has no example`);
      for (const { code } of blocks) assert(code.includes(hook), `${id} example lacks ${hook}`);
    }
  });

  it('follows the OS in the theme bootstrap when the stored mode is system', () => {
    const expressions = skillDocs.flatMap(({ text }) =>
      [...text.matchAll(/classList\.toggle\('dark',\s*(m\s*===\s*'dark'.*?\.matches\))\)/g)].map(match => match[1]!),
    );
    assert.equal(expressions.length, 4);
    for (const expression of expressions) {
      for (const [m, osDark, dark] of [['system', true, true], ['system', false, false], [null, true, true], ['light', true, false], ['dark', false, true]] as const) {
        const matchMedia = () => ({ matches: osDark });
        assert.equal(runInNewContext(expression, { m, matchMedia, window: { matchMedia } }), dark, `${m} ${osDark}: ${expression}`);
      }
    }
  });
});
