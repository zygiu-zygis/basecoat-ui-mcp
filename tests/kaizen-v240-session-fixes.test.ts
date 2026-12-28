// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runComponentSyntax } from '../src/tools/component-syntax.js';
import { runCreativeDirector } from '../src/tools/creative-director.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runRulesEnforcer } from '../src/tools/rules-enforcer.js';
import { unknownParamError } from '../src/tools/suggest.js';
import { validateComposition } from '../src/tools/validate.js';

test('M-01: cms mode allowlists standard WordPress and WooCommerce classes', () => {
  const html = [
    '<img class="attachment-woocommerce_single attachment-medium_large attachment-300x300 attachment-full" alt="Product" src="/a.jpg">',
    '<input class="input-text" aria-label="Quantity">',
    '<ul class="menu"><li class="item-0 menu-item-42 page-item-7 cat-item-3">Home</li></ul>',
  ].join('\n');

  const cmsResult = validateComposition(html, { cms: true });
  const cmsErrors = cmsResult.issues.filter(i => i.rule === 'invalid-basecoat-class');
  assert.deepEqual(cmsErrors, []);

  // Strict non-CMS mode still rejects unknown component-family classes.
  const strictResult = validateComposition('<img class="attachment-woocommerce_single" alt="x" src="/a.jpg">');
  assert(strictResult.issues.some(i => i.rule === 'invalid-basecoat-class'));
});

test('M-02: emoji-usage ignores HTML comments and script/style blocks and reports codepoint', () => {
  const masked = [
    '<!-- \u{1F525} comment emoji -->',
    '<style>/* \u{1F680} */ .x { color: inherit; }</style>',
    '<script>const wpEmoji = "\u{1F600}";</script>',
    '<p>Clean markup</p>',
  ].join('\n');
  assert(!validateComposition(masked, { cms: true }).issues.some(i => i.rule === 'emoji-usage'));

  const real = '<p>Hot \u{1F525}</p>';
  const emojiIssue = validateComposition(real).issues.find(i => i.rule === 'emoji-usage');
  assert(emojiIssue, 'expected emoji-usage error on visible text');
  assert(emojiIssue.message.includes('U+1F525'), `expected U+1F525 in ${emojiIssue.message}`);
});

test('M-03 & M-04: quality inspector reports duplicate rule count and lines within 1999 bytes', () => {
  const html = [
    '<div class="gap-1">1</div>',
    '<div class="gap-1">2</div>',
    '<div class="gap-1">3</div>',
  ].join('\n');
  const report = runQualityInspector(html);
  assert.equal(report.summary.warnings, 3);
  assert(Buffer.byteLength(JSON.stringify(report), 'utf8') <= 1999);
  const row = report.syntaxViolations.find(v => v.rule === 'spacing-rhythm') as
    | { count?: number; lines?: number[] }
    | undefined;
  assert(row, 'expected spacing-rhythm row');
  assert.equal(row.count, 3);
  assert.deepEqual(row.lines, [1, 2, 3]);
  // Compatibility aliases remain present when budget permits.
  assert(Array.isArray(report.ariaOmissions));
  assert(Array.isArray(report.accessibilityOmissions));
  assert(Array.isArray(report.autoFixSuggestions));
});

test('M-06: rules enforcer truncates at word boundaries and reports returnedCount/truncated', () => {
  const res = runRulesEnforcer({ category: 'all' }) as {
    ruleCount: number;
    returnedCount?: number;
    truncated?: boolean;
    rules: Array<{ rule?: string; forbidden?: string[]; required?: string[] }>;
  };
  assert(Buffer.byteLength(JSON.stringify(res), 'utf8') <= 1999);
  assert.equal(res.ruleCount, 40);
  assert(res.rules.length < res.ruleCount);
  assert.equal(res.returnedCount, res.rules.length);
  assert.equal(res.truncated, true);
  for (const r of res.rules) {
    if (r.rule && r.rule.endsWith('...')) {
      assert(!/\s\.\.\.$/.test(r.rule), `unexpected trailing space before ellipsis: ${r.rule}`);
    }
  }
});

test('M-07: creative director truncates at word boundaries and labels 4px compact density only', () => {
  const comp = runCreativeDirector({ topic: 'composition', stylePack: 'vega' }) as {
    guidance?: { guidance?: string[] };
  };
  assert(Buffer.byteLength(JSON.stringify(comp), 'utf8') <= 1999);
  for (const line of comp.guidance?.guidance ?? []) {
    if (line.endsWith('...')) {
      assert(!/\s\.\.\.$/.test(line), `unexpected trailing space before ellipsis: ${line}`);
    }
  }

  const ws = runCreativeDirector({ topic: 'whitespace', stylePack: 'vega' }) as {
    guidance?: { rhythmScale?: string[] };
  };
  assert(Buffer.byteLength(JSON.stringify(ws), 'utf8') <= 1999);
  assert(
    ws.guidance?.rhythmScale?.[0]?.includes('compact density only'),
    `expected compact density note in ${ws.guidance?.rhythmScale?.[0]}`,
  );
});

test('M-09: nav.tabs link navigation skips JS controller requirement while tablist nav keeps it', () => {
  const navLinks = '<nav class="tabs" aria-label="Section"><a href="/a" aria-current="page">A</a><a href="/b">B</a></nav>';
  const navLinkRules = validateComposition(navLinks).issues.map(i => i.rule);
  assert(!navLinkRules.includes('missing-js-module'), navLinkRules.join(','));
  assert(!navLinkRules.includes('missing-js-runtime'), navLinkRules.join(','));

  const navTablist = '<nav class="tabs" aria-label="Tabs"><div role="tablist"><button role="tab" type="button">A</button></div></nav>';
  assert(validateComposition(navTablist).issues.some(i => i.rule === 'missing-js-module'));
});

test('M-10: component syntax inserts data-state before self-closing slash on slider', () => {
  const res = runComponentSyntax({ component: 'slider', state: 'default', environment: 'html' });
  const markup = res.markup;
  assert(!/\/\s+data-state=/.test(markup), `attribute inserted after slash: ${markup}`);
  assert(/data-state="default"\s*\/>/.test(markup), `expected data-state before />: ${markup}`);
});

test('M-11: react-runtime ignores plain HTML prose while catching real React imports and hooks', () => {
  assert(!validateComposition('<p>Call useState( in docs</p>').issues.some(i => i.rule === 'react-runtime'));
  assert(!validateComposition('<code>import React from "react"</code>').issues.some(i => i.rule === 'react-runtime'));
  assert(validateComposition('<script>useState(0);</script>').issues.some(i => i.rule === 'react-runtime'));
  assert(validateComposition('<div>{useState(0)}</div>').issues.some(i => i.rule === 'react-runtime'));
  assert(validateComposition("import React from 'react';\nconst root = createRoot(el);\nreturn <App />;").issues.some(i => i.rule === 'react-runtime'));
});

test('M-12: unclosed HTML comment, script, and style tags produce validation errors', () => {
  const unclosedComment = validateComposition('<!-- unclosed\n<div class="btn-primary">bad</div>');
  assert.equal(unclosedComment.valid, false);
  assert(unclosedComment.issues.some(i => i.rule === 'html-parser-unclosed-comment' && i.severity === 'error'));

  const unclosedScript = validateComposition('<script>const x = 1;');
  assert.equal(unclosedScript.valid, false);
  assert(unclosedScript.issues.some(i => i.rule === 'html-parser-unclosed-tag' && i.severity === 'error'));

  const unclosedStyle = validateComposition('<style>body { color: red; }');
  assert.equal(unclosedStyle.valid, false);
  assert(unclosedStyle.issues.some(i => i.rule === 'html-parser-unclosed-tag' && i.severity === 'error'));
});

test('A-05: unknownParamError skips unrelated Levenshtein suggestions', () => {
  const msg = unknownParamError('validate_markup', 'markup', ['code', 'html', 'filePath', 'cms']);
  assert(!msg.includes('Did you mean'), `unexpected suggestion in: ${msg}`);

  const close = unknownParamError('validate_markup', 'makrup', ['code', 'html', 'markup', 'cms']);
  assert.match(close, /Did you mean "markup"\?/);

  const affix = unknownParamError('get_macro_block', 'blockId', ['id', 'section']);
  assert.match(affix, /Did you mean "id"\?/);
});
