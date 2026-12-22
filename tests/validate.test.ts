// Copyright Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parseHtml, parseHtmlWithDiagnostics, scriptImports } from '../src/tools/html.js';
import { validateComposition } from '../src/tools/validate.js';

const rules = (code: string) => validateComposition(code).issues.map(issue => issue.rule);
const semanticRules = (code: string) => validateComposition(code, { semanticProfile: 'default' }).issues.map(issue => issue.rule);

describe('HTML lexer', () => {
  it('parses ASCII, non-emoji Unicode, quotes, and escaped dynamic expressions', () => {
    const nodes = parseHtml('<div title="ASCII" data-label="Žodis"><span title={condition ? "a \\"quote\\"" : \'b\'}>Tekstas</span></div>');
    assert.equal(nodes[0]!.attrs.title, 'ASCII');
    assert.equal(nodes[0]!.attrs['data-label'], 'Žodis');
    assert.equal(nodes[1]!.dynamic, true);
    assert.equal(nodes[0]!.line, 1);
    assert.equal(nodes[0]!.column, 1);
  });

  it('does not take a path or a lone "<?" in an attribute for a comment or a PHP block', () => {
    const tags = (code: string) => parseHtml(code).map(node => node.tag);
    assert.deepEqual(tags('<button onClick={() => {\n // see src/*\n go() }}>x</button><img src="x.png">{/* end */}'), ['button', 'img']);
    for (const line of ['s.split(/[/*]/);', "// don't match /*.css", '// (/*) glob', '// src/{a,b}/* files']) {
      assert.deepEqual(tags(`<button onClick={() => {\n ${line}\n go() }}>x</button><img src="x.png"><style>.a{/* x */}</style>`), ['button', 'img', 'style'], line);
    }
    for (const attr of ['title={`${`a // b`}`}', 'label={<i>a // b</i>}', 'title={s.split(/[ //]/)}', 'title={/[^/*]/.test(s)}', 'x={"<?="}']) {
      assert.deepEqual(tags(`<div ${attr} class="a">x</div>\n<img src="x.png">\n<style>.a{/* x */}</style><p>why?></p>\n`), ['div', 'img', 'style', 'p'], attr);
    }
    assert.deepEqual(tags('<div title="a <? b">x</div><img src="x.png"><p>why?></p>'), ['div', 'img', 'p']);
    assert.deepEqual(tags('<p data-x={a /* it\'s */ + b}>y</p><b>z</b>'), ['p', 'b']);
  });

  it('ends a PHP block in a tag at its own "?>", not at one in a string or comment', () => {
    for (const php of ["echo $a ? 'x?>' : '';", 'echo "\\"?>";', "/* it's ?> */ echo 1;"]) {
      const result = parseHtmlWithDiagnostics(`<div <?php ${php} ?> class="a">x</div><img src="x.png">`);
      assert.deepEqual(result.nodes.map(node => [node.tag, node.classes]), [['div', ['a']], ['img', []]], php);
      assert.deepEqual(result.diagnostics, [], php);
    }
    assert.deepEqual(parseHtml(`<div <?php echo <<<X\nit's\nX; ?> class="a">x</div><p>don't</p><p <?php echo 1; ?> class="b">z</p>`).map(node => node.classes), [['a'], [], ['b']]);
    assert.deepEqual(parseHtml('<div <?php it\'s ?> id="a">x</div><img src="x.png">').map(node => node.tag), ['div', 'img']);
  });

  it('keeps a capitalised void tag without a closer void', () => {
    const codes = (code: string) => parseHtmlWithDiagnostics(code).diagnostics.map(item => item.code);
    assert.deepEqual(codes('<div><Img src="a.png" alt="a"><Br><p>x</p></div>'), []);
    assert.deepEqual(codes('<div><Link to="/a">x</Link></div>'), []);
    assert.deepEqual(codes('<p>a<Br>b</p><!-- </Br> -->'), []);
  });

  it('ignores comments, frontmatter, and script/style markup strings', () => {
    const code = `---
const example = '<div class="card">';
---
<!-- <article class="card"> -->
<script>const example = '<section class="card">';</script>
<style>.example::before { content: '<div>'; }</style>
<main title="a > b"><p>Text</p></main>`;
    const nodes = parseHtml(code);
    assert.deepEqual(nodes.map(node => node.tag), ['script', 'style', 'main', 'p']);
    assert.equal(nodes[2]!.attrs.title, 'a > b');
    assert.equal(nodes[3]!.parent, 2);
    assert.equal(nodes[2]!.line, 7);
  });

  it('keeps void elements out of the ancestor stack', () => {
    const nodes = parseHtml('<main><input class="input"><br><p>Text</p></main>');
    assert.equal(nodes[3]!.parent, 0);
  });

  it('flags dynamic attributes without interpreting quoted expression markup', () => {
    const nodes = parseHtml('<div class:list={[active && "card", { hidden: false }]}><p title={"a > b"}>Text</p></div>');
    assert.deepEqual(nodes.map(node => node.tag), ['div', 'p']);
    assert(nodes.every(node => node.dynamic));
    assert(rules('<div class:list={["card"]}></div>').includes('dynamic-attributes'));
  });

  it('extracts literal imports but ignores documentation strings and comments', () => {
    const source = `
const docs = 'import "basecoat-css/all"';
const template = \`import "basecoat-css/all"\`;
// import "basecoat-css/all";
/* import "basecoat-css/all"; */
import "basecoat-css/basecoat";
import { value as name } from "basecoat-css/tabs";
await import("basecoat-css/popover");`;
    assert.deepEqual(scriptImports(source), ['basecoat-css/basecoat', 'basecoat-css/tabs', 'basecoat-css/popover']);
  });
});

describe('composition validation', () => {
  it('accepts the curated offline dashboard sidebar anatomy and landmark label', () => {
    const result = validateComposition(`
      <div class="sidebar-backdrop" data-sidebar-backdrop aria-hidden="true"></div>
      <aside class="sidebar" aria-label="Sidebar">
        <svg class="sidebar-icon" aria-hidden="true"></svg>
      </aside>
    `);
    assert.equal(result.valid, true);
    assert.equal(result.issues.filter(issue => issue.rule === 'invalid-basecoat-class').length, 0);
    assert.equal(result.issues.filter(issue => issue.rule === 'a11y-landmark-label').length, 0);
  });

  it('does not allow unregistered sidebar anatomy classes', () => {
    const result = validateComposition('<aside class="sidebar-unknown" aria-label="Sidebar"></aside>');
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.rule === 'invalid-basecoat-class'));
  });

  it('rejects runtime network access in offline compositions', () => {
    const result = validateComposition('<script>fetch("/api/records"); const socket = new WebSocket("/live");</script>');
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.rule === 'runtime-network'));
  });

  it('rejects React runtime and JSX component output', () => {
    const result = validateComposition(`import React from 'react';\nconst root = createRoot(el);\nreturn <Dashboard />;`);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(issue => issue.rule === 'react-runtime'));
  });

  it('detects cards nested through intermediate containers as warnings', () => {
    const result = validateComposition('<div class="card"><section><div class="card"></div></section></div>');
    assert.equal(result.valid, true);
    assert(result.issues.some(issue => issue.rule === 'nested-cards' && issue.severity === 'warning'));
  });

  it('allows subcards marked with data-variant="subcard" or card-compact', () => {
    assert.deepEqual(rules('<div class="card"><div class="card card-compact"></div></div>'), []);
    assert.deepEqual(rules('<div class="card"><div class="card" data-variant="subcard"></div></div>'), []);
    assert.deepEqual(rules('<div class="card"><div class="card subcard"></div></div>'), []);
  });

  it('allows cards inside an approved canvas host', () => {
    assert.deepEqual(
      rules('<section data-role="canvas" data-macro="canvas"><div class="card"></div><div class="card"></div></section>'),
      [],
    );
    assert.deepEqual(
      rules('<div class="card" data-role="canvas"><section><div class="card"></div></section></div>'),
      [],
    );
  });

  it('still bans true card-in-card outside a canvas marker', () => {
    assert(rules('<div class="card"><div class="card"></div></div>').includes('nested-cards'));
  });

  it('detects legacy ui-card nesting and legacy class vocabulary', () => {
    const found = rules('<div class="ui-card"><div class="ui-card"><button class="btn-primary">Save</button></div></div>');
    assert(found.includes('nested-cards'));
    assert(found.includes('invalid-basecoat-class'));
  });

  it('accepts sibling cards and custom project classes', () => {
    assert.deepEqual(rules('<div class="card site-custom"></div><div class="card"></div>'), []);
  });

  it('rejects unrecognized Basecoat family classes against upstream vocabulary', () => {
    for (const name of ['btn-nonsense', 'ui-card-body', 'dialog-content']) {
      assert(rules(`<div class="${name}"></div>`).includes('invalid-basecoat-class'), name);
    }
    assert.deepEqual(rules('<div class="card-title card-description card-action table-container project-widget ui-custom"></div>'), []);
  });

  it('does not confuse Tailwind utilities with Basecoat component namespaces', () => {
    assert.deepEqual(rules('<div class="table-fixed table-cell md:table-row select-none field-sizing-content"></div>'), []);
  });

  it('recognizes runtime and selective tabs imports in processed scripts', () => {
    assert.deepEqual(rules('<div class="tabs"></div><script>import "basecoat-css/basecoat"; import "basecoat-css/tabs";</script>'), []);
  });

  it('reports missing runtime and module independently', () => {
    assert(rules('<div class="tabs"></div><script>import "basecoat-css/tabs";</script>').includes('missing-js-runtime'));
    assert(rules('<div class="tabs"></div><script>import "basecoat-css/basecoat";</script>').includes('missing-js-module'));
  });

  it('does not accept quoted or commented fake imports', () => {
    const found = rules('<div class="tabs"></div><script>const docs = `import "basecoat-css/all"`; // import "basecoat-css/all"\n</script>');
    assert(found.includes('missing-js-runtime'));
    assert(found.includes('missing-js-module'));
  });

  it('does not count Astro server frontmatter imports as browser runtime', () => {
    assert(rules('---\nimport "basecoat-css/all";\n---\n<div class="tabs"></div>').includes('missing-js-runtime'));
  });

  it('reports component modules loaded before their runtime', () => {
    assert(rules('<div class="tabs"></div><script>import "basecoat-css/tabs"; import "basecoat-css/basecoat";</script>').includes('js-import-order'));
  });

  it('requires the range controller for native range inputs only', () => {
    const missing = validateComposition('<input id="r" type="RANGE">');
    assert(missing.issues.some(issue => issue.rule === 'missing-js-module'));
    assert(missing.issues.some(issue => issue.message.includes('basecoat-css/range')));
    assert(!rules('<input id="t" type="text">').includes('missing-js-module'));
    assert.deepEqual(rules('<input id="r" type="range"><script>import "basecoat-css/basecoat"; import "basecoat-css/range";</script>'), []);
  });

  it('recognizes actual local script sources including the all bundle', () => {
    assert.deepEqual(rules('<div class="tabs"></div><script src="/vendor/all.min.js"></script>'), []);
    assert.deepEqual(rules('<div class="tabs"></div><script src="/vendor/basecoat.min.js"></script><script src="/vendor/tabs.min.js"></script>'), []);
  });

  it('recognizes exported minified package import paths', () => {
    assert.deepEqual(rules('<div class="tabs"></div><script>import "basecoat-css/basecoat.min"; import "basecoat-css/tabs.min";</script>'), []);
    assert(rules('<div class="tabs"></div><script>import "basecoat-css/tabs.min"; import "basecoat-css/basecoat.min";</script>').includes('js-import-order'));
  });

  it('rejects all bundle imports as errors', () => {
    for (const path of ['basecoat-css/all', 'basecoat-css/all.min']) {
      const result = validateComposition(`<script>import "${path}";</script>`);
      assert.equal(result.valid, false);
      assert(result.issues.some(issue => issue.rule === 'all-js-bundle' && issue.severity === 'error'));
    }
    assert.deepEqual(rules('<script>const docs = \'import "basecoat-css/all"\'; // import "basecoat-css/all"\n</script>'), []);
  });

  it('ignores non-executable script data blocks', () => {
    for (const type of ['application/json', 'application/ld+json', 'text/plain']) {
      const found = rules(`<div class="tabs"></div><script type="${type}">import "basecoat-css/all";</script>`);
      assert(found.includes('missing-js-module'), type);
      assert(found.includes('missing-js-runtime'), type);
    }
  });

  it('warns that Astro inline or explicit module scripts bypass bare import bundling', () => {
    for (const attrs of ['is:inline', 'type="module"']) {
      assert(rules(`<div class="tabs"></div><script ${attrs}>import "basecoat-css/all";</script>`).includes('unbundled-bare-import'));
    }
    assert(!rules('<script is:inline>console.log("hello");</script>').includes('unbundled-bare-import'));
  });

  it('checks responsive, arbitrary, negative and important spacing utilities', () => {
    const found = rules('<div class="md:gap-3 gap-[17px] !px-5 -mt-2 [&:hover]:space-y-3"></div>');
    assert.equal(found.filter(rule => rule === 'spacing-rhythm').length, 5);
  });

  it('accepts the rhythm scale and auto margins', () => {
    assert.deepEqual(rules('<div class="gap-2 md:gap-4 mx-auto p-0 space-y-6 py-12"></div>'), []);
  });

  it('warns against decorative gradients', () => {
    assert(rules('<main class="bg-linear-to-r from-pink-500 to-violet-500"></main>').includes('random-gradient'));
  });

  it('checks multiple primary actions in one local group', () => {
    assert(rules('<div><button class="btn">A</button><button class="btn">B</button></div>').includes('primary-hierarchy'));
  });

  it('does not combine primary actions across independent groups', () => {
    assert(!rules('<div><button class="btn">A</button></div><div><button class="btn">B</button></div>').includes('primary-hierarchy'));
    assert(!rules('<div><button class="btn">Save</button><button class="btn" data-variant="ghost">Cancel</button></div>').includes('primary-hierarchy'));
  });

  it('detects inherited centering and respects explicit left alignment', () => {
    assert(rules('<main class="text-center"><h1>A</h1><p>B</p></main>').includes('everything-centered'));
    assert(!rules('<main class="text-center"><h1>A</h1><p class="text-left">B</p></main>').includes('everything-centered'));
  });

  it('validates Basecoat v1 button data attributes', () => {
    assert.deepEqual(rules('<button class="btn" data-variant="default">X</button>'), []);
    assert(rules('<button class="btn" data-size="huge">X</button>').includes('button-size'));
    assert.deepEqual(rules('<button class="btn" aria-label="X" data-variant="primary" data-size="icon-xs"></button>'), []);
    assert.deepEqual(rules('<button class="btn" data-variant="secondary" data-size="xs">X</button>'), []);
  });

  it('reports the source line for violations', () => {
    const result = validateComposition('<main>\n  <div class="gap-3"></div>\n</main>');
    assert.equal(result.issues[0]!.line, 2);
  });

  it('caps feedback at 24 issues with an explicit truncation flag', () => {
    const result = validateComposition('<div class="gap-3"></div>'.repeat(40));
    assert.equal(result.issues.length, 24);
    assert.equal(result.truncated, true);
    assert(result.issues.every(issue => issue.message.length <= 240));
  });

  it('keeps an invalid verdict when errors follow 24 truncated warnings', () => {
    const result = validateComposition('<div class="gap-3"></div>'.repeat(24) + '<button class="btn-nonsense"></button>');
    assert.equal(result.issues.length, 24);
    assert.equal(result.truncated, true);
    assert.equal(result.valid, false);
    assert.equal(result.errorsOmitted, true);
    assert(result.issues.some(issue => issue.rule === 'issues-truncated'));
  });

  it('returns valid true when only warnings are reported', () => {
    const result = validateComposition('<div class="gap-3"></div>');
    assert.equal(result.valid, true);
    assert(result.issues.some(issue => issue.rule === 'spacing-rhythm' && issue.severity === 'warning'));
  });

  it('allows common item anatomy hook classes used in project markup', () => {
    assert.deepEqual(
      rules('<div class="item"><h3 class="item-title">T</h3><p class="item-description">D</p><div class="item-media"></div><div class="item-content"></div><div class="item-actions"></div><header class="item-header"></header></div>'),
      [],
    );
    assert(rules('<div class="item-fake-hook"></div>').includes('invalid-basecoat-class'));
  });

  it('rejects oversized UTF-8 input before parsing', () => {
    const result = validateComposition('é'.repeat(131_073));
    assert.equal(result.valid, false);
    assert.equal(result.truncated, true);
    assert.deepEqual(result.issues.map(issue => issue.rule), ['input-size']);
  });

  it('accepts compact density micro-spacing and suppresses nav/badge/table noise', () => {
    const comfortable = validateComposition('<div class="p-3 gap-2.5"></div>');
    assert(comfortable.issues.some(issue => issue.rule === 'spacing-rhythm'));

    const compact = validateComposition('<div class="p-3 gap-2.5 gap-5"></div>', {
      densityProfile: 'compact',
    });
    assert.equal(compact.issues.filter(issue => issue.rule === 'spacing-rhythm').length, 0);

    const microNav = validateComposition(
      '<nav class="flex gap-1"><a class="px-1.5 py-1">Home</a><span class="badge px-1">New</span></nav><table><tr><td class="py-1 px-2.5">Cell</td></tr></table>',
      { densityProfile: 'compact' },
    );
    assert.equal(microNav.issues.filter(issue => issue.rule === 'spacing-rhythm').length, 0);
  });

  it('deduplicates semantic-token-available advisories by approvedUtility', () => {
    const result = validateComposition(
      '<div class="gap-2"></div><section class="gap-2 p-2"></section><aside class="gap-2"></aside>',
      { semanticProfile: 'default' },
    );
    const advisories = result.issues.filter(issue => issue.rule === 'semantic-token-available');
    const utilities = advisories.map(issue => issue.approvedUtility).sort();
    assert.deepEqual(utilities, ['gap-2', 'p-2']);
  });

  it('accepts empty input and states the static analysis limits', () => {
    const result = validateComposition('');
    assert.equal(result.valid, true);
    assert.deepEqual(result.issues, []);
    assert.equal(result.truncated, false);
    assert.match(result.limitations, /dynamic classes/);
    assert.match(result.limitations, /parent layout/);
  });
});

describe('semantic validation', () => {
  it('suggests semantic tokens for hardcoded spacing utilities', () => {
    assert(semanticRules('<div class="gap-2"></div>').includes('semantic-token-available'));
    assert(semanticRules('<div class="gap-4"></div>').includes('semantic-token-available'));
    assert(semanticRules('<div class="p-2"></div>').includes('semantic-token-available'));
    const result = validateComposition('<div class="gap-2"></div>', { semanticProfile: 'default' });
    const issue = result.issues.find(candidate => candidate.rule === 'semantic-token-available');
    assert.equal(issue?.semanticToken, 'gap-rhythm-sm');
    assert.equal(issue?.approvedUtility, 'gap-2');
    assert.match(issue?.repair ?? '', /Keep 'gap-2' as the executable class/);
  });

  it('suggests semantic tokens for hardcoded background utilities', () => {
    assert(semanticRules('<div class="bg-background"></div>').includes('semantic-token-available'));
    assert(semanticRules('<div class="bg-card"></div>').includes('semantic-token-available'));
    assert(semanticRules('<div class="border-border"></div>').includes('semantic-token-available'));
  });

  it('reports profile-aware unsupported spacing, colors, and typography', () => {
    assert(!semanticRules('<div class="gap-9"></div>').includes('semantic-token-available'));
    const found = semanticRules('<div class="gap-9 bg-red-500 text-lg"></div>');
    assert(found.includes('semantic-hardcoded-spacing'));
    assert(found.includes('semantic-hardcoded-color'));
    assert(found.includes('semantic-hardcoded-typography'));
  });

  it('separates semantic identities from executable utility classes', () => {
    const found = semanticRules('<div class="gap-rhythm-sm p-density-base bg-surface-primary text-body border-subtle m-0 mx-auto bg-transparent"></div>');
    assert.equal(found.filter(rule => rule === 'semantic-token-as-utility').length, 5);
    assert(!found.includes('semantic-hardcoded-spacing'));
    assert(!found.includes('semantic-hardcoded-color'));
  });

  it('does not classify non-color text, border, or background utilities as colors', () => {
    const found = semanticRules('<div class="text-center text-lg border-2 border-dashed bg-cover bg-center bg-no-repeat"></div>');
    assert(!found.includes('semantic-hardcoded-color'));
    assert(found.includes('semantic-hardcoded-typography'));
    assert(semanticRules('<div class="text-red-500 border-blue-500 bg-amber-100"></div>').filter(rule => rule === 'semantic-hardcoded-color').length === 3);
  });

  it('rejects invalid semantic identities and arbitrary colors', () => {
    const found = semanticRules('<div class="gap-rhythm-xxl bg-[#123456] text-[oklch(50%_0.2_20)]"></div>');
    assert(found.includes('semantic-token-invalid'));
    assert.equal(found.filter(rule => rule === 'arbitrary-color').length, 2);
  });

  it('preserves existing validation when semantic profile is not specified', () => {
    const regular = rules('<div class="gap-3"></div>');
    const withoutProfile = validateComposition('<div class="gap-3"></div>').issues.map(i => i.rule);
    assert.deepEqual(regular, withoutProfile);
  });

  it('works with invalid semantic profile gracefully', () => {
    const result = validateComposition('<div class="gap-2"></div>', { semanticProfile: 'nonexistent' });
    assert.equal(result.valid, false);
    assert(result.issues.some(issue => issue.rule === 'semantic-profile-invalid'));
  });
});

describe('semantic structure bindings', () => {
  it('rejects duplicate landmarks and invalid structural order', () => {
    const found = rules('<main><h1>A</h1></main><header>Late</header><main><h1>B</h1></main><footer>End</footer>');
    assert(found.includes('duplicate-main-landmark'));
    assert(found.includes('duplicate-primary-heading'));
    assert(found.includes('structural-order'));
  });

  it('ignores nested component headers and footers for page ordering', () => {
    const found = rules('<header>Page</header><main><article><footer>Card footer</footer><header>Card header</header></article></main><footer>Page footer</footer>');
    assert(!found.includes('structural-order'));
  });

  it('validates unique safe macro anchors', () => {
    const found = rules('<div data-macro-anchor="Bad Anchor"></div><div data-macro-anchor="content"></div><div data-macro-anchor="content"></div>');
    assert(found.includes('macro-anchor-invalid'));
    assert(found.includes('macro-anchor-duplicate'));
  });

  it('validates explicitly bound FSM recipes and states only', () => {
    assert.deepEqual(rules('<dialog data-state="open"></dialog>'), []);
    assert(rules('<dialog data-fsm-state="open"></dialog>').includes('fsm-binding-missing'));
    assert(rules('<dialog data-fsm-recipe="missing" data-fsm-state="open"></dialog>').includes('fsm-recipe-invalid'));
    assert(rules('<dialog data-fsm-recipe="dialog"></dialog>').includes('fsm-state-missing'));
    assert(!rules('<dialog data-fsm-recipe="dialog" data-fsm-state="open"></dialog>').some(rule => rule.startsWith('fsm-')));
    assert(!rules('<aside data-fsm-recipe="navigation" data-fsm-state="expanded"></aside>').some(rule => rule.startsWith('fsm-')));
    assert(!rules('<form data-fsm-recipe="auth-flow" data-fsm-state="idle"></form>').some(rule => rule.startsWith('fsm-')));
    assert(!rules('<div data-fsm-recipe="tabs" data-fsm-state="active"></div>').some(rule => rule.startsWith('fsm-')));
    assert(rules('<div data-fsm-recipe="tabs" data-fsm-state="invalid-state"></div>').includes('fsm-state-invalid'));
  });
});

describe('HTML parsing diagnostics', () => {
  it('reports a multiline unclosed element at its opening position', () => {
    const result = parseHtmlWithDiagnostics('<div>\n<span>');
    const span = result.diagnostics.find(diagnostic => diagnostic.message.includes('<span>'));
    assert.equal(span?.line, 2);
    assert.equal(span?.column, 1);
  });

  it('reports inner elements implicitly closed by mismatched nesting', () => {
    const result = parseHtmlWithDiagnostics('<div><span></div>');
    assert.deepEqual(
      result.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.message]),
      [['unclosed-tag', 'Unclosed tag <span> before closing </div>']],
    );
  });

  it('reports every element left unclosed at end of input', () => {
    const result = parseHtmlWithDiagnostics('<main>\n<section>\n<p>');
    assert.deepEqual(
      result.diagnostics.map(diagnostic => [
        diagnostic.message,
        diagnostic.line,
        diagnostic.column,
      ]),
      [
        ['Unclosed tag <main>', 1, 1],
        ['Unclosed tag <section>', 2, 1],
        ['Unclosed tag <p>', 3, 1],
      ],
    );
  });

  it('retains Astro lines while bounding quoted and dynamic attributes', () => {
    const result = parseHtmlWithDiagnostics(`---
const preview = '<aside data-example="ignored">';
---
<section title="a > b" data-state={active ? "x \\"quoted\\"" : \`y > z\`}>
<span></section>`);
    assert.deepEqual(result.nodes.map(node => node.tag), ['section', 'span']);
    assert.equal(result.nodes[0]?.attrs.title, 'a > b');
    assert.equal(result.nodes[0]?.dynamic, true);
    assert.deepEqual(
      result.diagnostics.map(diagnostic => [
        diagnostic.code,
        diagnostic.line,
        diagnostic.column,
      ]),
      [['unclosed-tag', 5, 1]],
    );
  });

  it('reports unclosed tags with position information', () => {
    const result = parseHtmlWithDiagnostics('<div><p>Text');
    assert.equal(result.nodes.length, 2);
    assert(result.diagnostics.some(d => d.code === 'unclosed-tag' && d.message.includes('<p>')));
  });

  it('reports unmatched closing tags', () => {
    const result = parseHtmlWithDiagnostics('<div></span>');
    assert(result.diagnostics.some(d => d.code === 'unmatched-closing-tag' && d.message.includes('span')));
  });

  it('reports invalid tag names', () => {
    const result = parseHtmlWithDiagnostics('<123invalid>');
    assert(result.diagnostics.some(d => d.code === 'invalid-tag-name'));
  });

  it('accepts the standard HTML doctype declaration', () => {
    const result = parseHtmlWithDiagnostics('<!DOCTYPE html><html><body><main>Dashboard</main></body></html>');
    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.nodes.find(node => node.tag === 'main')?.line, 1);
  });

  it('includes line and column information in diagnostics', () => {
    const result = parseHtmlWithDiagnostics('line 1\n  </span>');
    const diagnostic = result.diagnostics.find(d => d.code === 'unmatched-closing-tag');
    assert.equal(diagnostic?.line, 2);
    assert.equal(diagnostic?.column, 3);
  });

  it('reports malformed quoted input at its source location', () => {
    const result = parseHtmlWithDiagnostics('first\n<div title="unterminated>');
    assert.equal(result.diagnostics[0]?.code, 'unclosed-tag');
    assert.equal(result.diagnostics[0]?.line, 2);
    assert.equal(result.diagnostics[0]?.column, 1);
  });

  it('handles well-formed HTML without diagnostics', () => {
    const result = parseHtmlWithDiagnostics('<div><p>Text</p></div>');
    assert.equal(result.diagnostics.length, 0);
  });

  it('returns bounded parser diagnostics with line and column', () => {
    const result = validateComposition('<main>\n  </span>');
    const diagnostic = result.issues.find(issue => issue.rule === 'html-parser-unmatched-closing-tag');
    assert.equal(diagnostic?.line, 2);
    assert.equal(diagnostic?.column, 3);
    assert(result.issues.length <= 24);
  });
});

describe('theme consistency', () => {
  const rules = (code: string) => validateComposition(code).issues.map(issue => issue.rule);

  it('flags mixed prefers-color-scheme media and .dark class strategies', () => {
    const code = '<style>:root{--background:#fff}.dark{--background:#000}@media (prefers-color-scheme: dark){:root{--background:#000}}</style>';
    assert(rules(code).includes('theme-strategy-mixed'));
    assert(!rules('<style>@media (prefers-color-scheme: dark){:root{--x:1}}</style>').includes('theme-strategy-mixed'));
  });

  it('flags custom theme storage keys that diverge from basecoat themeMode', () => {
    const custom = "<script>if(localStorage.getItem('pw-sales-theme')==='dark')document.documentElement.classList.add('dark');</script>";
    assert(rules(custom).includes('theme-storage-key'));
    const basecoat = "<script>try{var m=localStorage.getItem('themeMode');document.documentElement.classList.toggle('dark',m==='dark');}catch(e){}</script>";
    assert(!rules(basecoat).includes('theme-storage-key'));
    const unrelated = "<script>localStorage.setItem('sidebar-open','1');document.documentElement.classList.toggle(`dark`,localStorage.getItem('themeMode')==='dark');</script>";
    assert(!rules(unrelated).includes('theme-storage-key'));
  });

  it('ignores lookalike classes such as .dark-mode in media-only stylesheets', () => {
    assert(!rules('<style>.dark-mode{}@media (prefers-color-scheme: dark){:root{--x:1}}</style>').includes('theme-strategy-mixed'));
  });
});

describe('dashboard audit rules and modern design tokens', () => {
  const auditRules = (code: string) =>
    validateComposition(code, { checkLegacySyntax: true, enforceFsm: true }).issues.map(i => i.rule);

  it('detects missing overflow container on data <table> and passes when wrapped', () => {
    const unwrapped = '<table class="table"><thead><tr><th>Header</th></tr></thead><tbody><tr><td>Data</td></tr></tbody></table>';
    assert(auditRules(unwrapped).includes('table-overflow-wrapper'));

    const wrapped = '<div class="overflow-x-auto"><table class="table"><thead><tr><th>Header</th></tr></thead><tbody><tr><td>Data</td></tr></tbody></table></div>';
    assert(!auditRules(wrapped).includes('table-overflow-wrapper'));
  });

  it('enforces tabular-nums on large KPI metric numbers and passes when present', () => {
    const missingTabular = '<div class="card p-6"><strong class="text-3xl font-semibold">$45,231.89</strong></div>';
    assert(auditRules(missingTabular).includes('kpi-metric-tabular-nums'));

    const withTabular = '<div class="card p-6"><strong class="text-3xl font-semibold tabular-nums">$45,231.89</strong></div>';
    assert(!auditRules(withTabular).includes('kpi-metric-tabular-nums'));
  });

  it('enforces text-right numeric alignment on table cells using tabular-nums', () => {
    const unaligned = '<div class="overflow-x-auto"><table class="table"><tbody><tr><td class="tabular-nums">$250.00</td></tr></tbody></table></div>';
    assert(auditRules(unaligned).includes('table-numeric-alignment'));

    const rightAligned = '<div class="overflow-x-auto"><table class="table"><tbody><tr><td class="tabular-nums text-right">$250.00</td></tr></tbody></table></div>';
    assert(!auditRules(rightAligned).includes('table-numeric-alignment'));
  });

  it('detects keyboard accessibility issue when outline-none is used without focus ring', () => {
    const nakedOutlineNone = '<button class="btn outline-none" type="button">Action</button>';
    assert(auditRules(nakedOutlineNone).includes('a11y-focus-ring'));

    const withFocusRing = '<button class="btn outline-none focus-visible:ring-2 focus-visible:ring-ring" type="button">Action</button>';
    assert(!auditRules(withFocusRing).includes('a11y-focus-ring'));
  });

  it('rejects arbitrary hex colors in utilities in favor of semantic tokens', () => {
    const arbitraryHex = '<div class="bg-[#ff0000] text-[#123456]">Content</div>';
    assert(auditRules(arbitraryHex).includes('arbitrary-color'));
  });

  it('rejects deprecated Tailwind v3 utilities', () => {
    const v3Deprecated = '<div class="bg-opacity-50 flex-shrink-0 text-opacity-80">Content</div>';
    assert(auditRules(v3Deprecated).includes('tailwind-v3-deprecated'));
  });

  it('enforces WCAG/APCA contrast pairings for semantic surfaces', () => {
    const badContrast = '<div class="bg-primary text-primary">Unreadable</div>';
    assert(auditRules(badContrast).includes('color-contrast-wcag'));

    const goodContrast = '<div class="bg-primary text-primary-foreground">Readable high-contrast text</div>';
    assert(!auditRules(goodContrast).includes('color-contrast-wcag'));
  });
});

describe('Basecoat 1.4.5 validation rules', () => {
  const rules = (code: string) => validateComposition(code).issues.map(i => i.rule);

  it('warns on legacy compat classes while preserving compat import suppression', () => {
    const legacy = rules('<button class="btn-outline">Save</button>');
    assert(legacy.includes('legacy-compat-class'));
    assert(legacy.includes('invalid-basecoat-class'));

    const withCompat = rules('<style>@import "basecoat-css/compat";</style><button class="btn-outline">Save</button>');
    assert(withCompat.includes('legacy-compat-class'));
    assert(!withCompat.includes('invalid-basecoat-class'));
  });

  it('detects surface-double-framing on .card ring wrappers and overlay-nested cards', () => {
    assert(rules('<div class="card ring-1"></div>').includes('surface-double-framing'));
    assert(rules('<div class="border"><div class="card"></div></div>').includes('surface-double-framing'));
    assert(rules('<dialog class="dialog"><div class="card"></div></dialog>').includes('surface-double-framing'));
  });

  it('warns on unlayered element resets outside @layer base', () => {
    assert(rules('<style>button { background: transparent; }</style>').includes('unlayered-css-reset'));
    assert(!rules('<style>@layer base { button { background: transparent; } }</style>').includes('unlayered-css-reset'));
  });

  it('recognizes Basecoat 1.4.5 classes and JS controller requirements', () => {
    assert.deepEqual(
      rules('<div class="message-scroller typeset"><article class="message"><div class="bubble">Hi</div><div class="trace">Step 1</div></article></div>'),
      [],
    );
    const sheetMissing = rules('<dialog class="sheet" data-side="right"></dialog>');
    assert(sheetMissing.includes('missing-js-module'));
    assert.deepEqual(
      rules('<dialog class="sheet" data-side="right"></dialog><script>import "basecoat-css/basecoat"; import "basecoat-css/drawer";</script>'),
      [],
    );
    assert(rules('<div class="carousel"><button type="button">Next</button></div>').includes('missing-js-module'));
    assert.deepEqual(
      rules('<div class="carousel"><button type="button">Next</button></div><script>import "basecoat-css/basecoat"; import "basecoat-css/carousel";</script>'),
      [],
    );
    assert(rules('<div class="code-block"><button type="button">Copy</button></div>').includes('missing-js-module'));
    assert.deepEqual(
      rules('<div class="code-block"><button type="button">Copy</button></div><script>import "basecoat-css/basecoat"; import "basecoat-css/code-block";</script>'),
      [],
    );
  });
});

describe('CSS rule traps', () => {
  const css = (body: string) => rules(`<style>${body}</style>`);

  it('sees the first rule inside an at-rule block', () => {
    assert(css('@layer base { input:invalid { color: red; } }').includes('premature-css-invalid'));
    assert(css('@media (min-width: 40rem) { .select { appearance: none; background-image: url(a.svg); } }').includes('select-webkit-appearance'));
    assert(css('.select { appearance: none; background-image: url(a.svg); &:hover { color: red; } }').includes('select-webkit-appearance'));
  });

  it('keeps the token collision check when :root holds a nested rule', () => {
    assert(css(':root { --card: #fff; --secondary: #fff; @media (min-width: 40rem) { color: red; } }').includes('secondary-card-surface-collision'));
  });

  it('warns on an unlayered reset even when the block also uses @layer base', () => {
    assert(css('@layer base { a { color: inherit; } } button { background: transparent; }').includes('unlayered-css-reset'));
    assert(css('@layer theme, base;\nbutton { background: transparent; }').includes('unlayered-css-reset'));
    assert(css('/* reset */\nbutton { background: transparent; }').includes('unlayered-css-reset'));
    assert(css('.x, a { color: inherit; }').includes('unlayered-css-reset'));
    assert(!css('@layer base { @media print { a { color: #000; } } .x::after { content: "}"; } button { margin: 0; } }').includes('unlayered-css-reset'));
  });

  it('warns on a reset that follows PHP, an HTML CDO wrapper or a line comment', () => {
    for (const body of [
      '\n<?php if (is_admin()) : ?>\nbutton { margin:0 }\n<?php endif; ?>\n',
      '.x{color:<?php echo $c; ?>}\n<?php echo $extra; ?>\nbutton { margin:0 }',
      '<!--\nbutton { margin:0 }\n-->',
      '\n// reset\nbutton { margin:0 }',
      '@layer base {\n// old {\n}\nbutton { margin:0 }',
    ]) {
      assert(css(body).includes('unlayered-css-reset'), body);
    }
    assert(!css('@layer base {\n<?php if ($a) { ?>\nbutton { margin:0 }\n<?php } ?>\n}').includes('unlayered-css-reset'));
  });

  it('does not treat a descendant selector as an element reset', () => {
    assert(!css('.nav a { color: red; }').includes('unlayered-css-reset'));
    assert(!css('@layer base { a { color: inherit; } }\n.nav a { color: red; }').includes('unlayered-css-reset'));
    assert(!css('.x { font-family: Menlo, Input, monospace; }').includes('unlayered-css-reset'));
  });
});

describe('markup that used to hide the rest of a tag or file', () => {
  it('keeps the attributes after PHP inside an opening tag', () => {
    const button = rules('<button <?php echo $item->attr; ?> class="btn btn-wide" data-size="icon">x</button>');
    assert(button.includes('invalid-basecoat-class'));
    assert(button.includes('a11y-button-icon-label'));
    assert(rules('<article id=post-<?= $id ?> <?php post_class(); ?> class="card border">x</article>').includes('card-double-border'));
    assert(rules('<div <?php echo $x ?> class="card border"></div>').includes('card-double-border'));
    assert(rules('<div class="<?php echo $a["k"]; ?> card border"></div>').includes('card-double-border'));
  });

  it('does not judge a PHP value in an enum attribute', () => {
    assert.deepEqual(rules('<button class="btn" data-variant="<?php echo $v; ?>" data-size="<?= $s ?>">Go</button>'), []);
  });

  it('reports a tag that swallows the rest of the input as an error', () => {
    const result = validateComposition('<div class="a>x</div>\n<div class="card border"></div>');
    const issue = result.issues.find(candidate => candidate.rule === 'html-parser-unclosed-tag');
    assert.equal(result.valid, false);
    assert.equal(issue?.severity, 'error');
    assert.match(issue?.message ?? '', /not audited/);
  });

  it('skips block comments inside attribute braces', () => {
    for (const code of [
      "<div data-x={value /* don't drop */}></div>\n<div class=\"card border\"></div>",
      "<div data-x={v /* don't */} class=\"card border\"></div>",
    ]) {
      assert(rules(code).includes('card-double-border'), code);
      assert(!rules(code).includes('html-parser-unclosed-tag'), code);
    }
  });

  it('reads an unquoted href ending in a slash as a value, not as self-closing', () => {
    assert(rules('<a href=/lt/><button class="btn">LT</button></a>').includes('a11y-nested-interactive'));
    assert.deepEqual(parseHtmlWithDiagnostics('<br class=x /><div class=y/><p>a</p></div>').diagnostics, []);
    assert.equal(parseHtml('<img src=a.png /><p>a</p>')[1]!.parent, null);
  });

  it('does not treat PascalCase components as void elements', () => {
    assert.deepEqual(parseHtmlWithDiagnostics('<Link href="/a">Go</Link><Source>x</Source>').diagnostics, []);
  });

  it('ignores Astro expression comments but keeps the markup between them', () => {
    const astro = (body: string) => validateComposition(body, { environment: 'astro' }).issues.map(issue => issue.rule);
    const commented = '{/* <div class="card border">old</div> */}\n{/* <h1>old</h1> */}\n<h1>New</h1>';
    assert.deepEqual(astro(commented), []);
    assert.deepEqual(rules(`---\nconst a = 1;\n---\n${commented}`), []);
    assert(astro('<p>{/* note */ title}</p>\n<div class="card border"></div>\n{/* end */}').includes('card-double-border'));
  });
});

describe('false verdicts on valid markup', () => {
  const contrast = (code: string) => validateComposition(code).issues.filter(issue => issue.rule === 'color-contrast-wcag');

  it('does not guess a background it cannot know', () => {
    for (const code of [
      '<span class="bg-green-600 text-white">x</span>',
      '<div class="bg-slate-900"><p class="text-white">x</p></div>',
      '<div class="bg-brand"><span class="text-background">x</span></div>',
      '<div class="bg-linear-to-r from-black"><p class="text-white">x</p></div>',
      '<div style="background-color:#111"><p class="text-white">x</p></div>',
      '<div style="color: red; background: url(a.png)"><p class="text-muted-foreground">x</p></div>',
      '<button type="button" class="btn"><span class="text-primary-foreground">x</span></button>',
      '<p class="text-white">x</p>',
    ]) {
      assert.deepEqual(contrast(code), [], code);
    }
  });

  it('still rejects pairings with a known or default background', () => {
    for (const code of [
      '<div class="bg-white"><p class="text-white">x</p></div>',
      '<div class="bg-card bg-cover" style="background-size: cover"><p class="text-card">x</p></div>',
      '<p class="text-secondary">x</p>',
    ]) {
      assert.equal(contrast(code).length, 1, code);
    }
    const muted = contrast('<div class="bg-muted"><p class="text-muted-foreground">x</p></div>');
    assert.match(muted[0]?.repair ?? '', /'text-foreground'/);
  });

  it('leaves Vue and Svelte component tags and HTML comments alone', () => {
    const code = '<main>\n  <Button>Go</Button>\n</main>';
    for (const environment of ['vue', 'svelte'] as const) {
      assert(!validateComposition(code, { environment }).issues.some(issue => issue.rule === 'react-runtime'), environment);
    }
    assert(!rules('<!-- uses <Button> later -->\n<p>x</p>').includes('react-runtime'));
    assert(rules(code).includes('react-runtime'));
    assert(validateComposition('import React from "react";', { environment: 'vue' }).issues.some(issue => issue.rule === 'react-runtime'));
  });

  it('accepts legal signs and reports the line of a real emoji', () => {
    const signs = String.fromCharCode(0x00a9, 0x0020, 0x00ae, 0x0020, 0x2122);
    assert(!rules(`<footer><p>${signs} 2026 Acme</p></footer>`).includes('emoji-usage'));
    const code = `<!-- one\ntwo -->\n<p>x</p>\n<p>${String.fromCodePoint(0x1f680)}</p>`;
    assert.equal(validateComposition(code).issues.find(issue => issue.rule === 'emoji-usage')?.line, 4);
    const script = `/* one\ntwo */\nconst label = '${String.fromCodePoint(0x1f680)}';`;
    assert.equal(validateComposition(script, { environment: 'js' }).issues.find(issue => issue.rule === 'emoji-usage')?.line, 3);
  });

  it('accepts the chart-container class that every chart blueprint requires', () => {
    const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog/charts-catalog.json', import.meta.url), 'utf8')) as {
      charts: Record<string, { html: string; apexHtml?: string }>;
    };
    const flagged = Object.entries(catalog.charts).filter(([, chart]) =>
      [chart.html, chart.apexHtml ?? ''].some(html => rules(html).includes('invalid-basecoat-class')),
    );
    assert.deepEqual(flagged.map(([id]) => id), []);
  });
});

describe('external dependency ban', () => {
  const cdn = (code: string, options: Parameters<typeof validateComposition>[1] = {}) =>
    validateComposition(code, options).issues.filter(issue => issue.rule === 'cdn-dependency').length;

  it('covers protocol-relative URLs', () => {
    assert.equal(cdn('<script src="//cdn.jsdelivr.net/npm/x.js"></script><link rel="stylesheet" href="//cdn.jsdelivr.net/npm/x.css">'), 2);
    assert.equal(cdn('<link rel="canonical" href="//www.example.com/"><script src="https://www.example.com/a.js"></script>'), 0);
    assert.equal(cdn('<script src="//www.example.com/a.js"></script>', { allowedOrigins: ['//www.example.com'] }), 0);
    assert.equal(cdn('<script src="//host.example/wp-includes/js/a.js"></script>', { cms: true }), 0);
  });

  it('covers URL imports in module scripts and JS modules', () => {
    assert.equal(cdn('<script type="module">\nimport "https://esm.sh/basecoat-css/tabs.min.js";\nawait import("//esm.sh/x");\n</script>'), 2);
    const module = 'const a = 1;\nimport x from "https://esm.sh/x";';
    assert.equal(validateComposition(module, { environment: 'js' }).issues.find(issue => issue.rule === 'cdn-dependency')?.line, 2);
    assert.equal(cdn('import x from "https://www.example.com/x.js";', { environment: 'ts', allowedOrigins: ['https://www.example.com'] }), 0);
    assert.equal(cdn('<script type="module">import "./local.js"; import "basecoat-css/basecoat";</script>'), 0);
  });
});
