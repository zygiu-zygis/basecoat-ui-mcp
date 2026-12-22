// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { handleGetRhythmRules } from '../src/semantics/tools.js';
import { createServer } from '../src/server/index.js';
import { runQualityInspector } from '../src/tools/quality-inspector.js';
import { runSetupConfig } from '../src/tools/setup-config.js';
import { validateComposition } from '../src/tools/validate.js';

const execFileAsync = promisify(execFile);
const repoRootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const serverBin = join(repoRootDir, 'dist', 'server', 'stdio.js');

test('v2.3.2 allows sanctioned brain scratch filePaths with theme projectRoot CSS discovery while blocking symlinks and escapes', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'basecoat-v232-scratch-'));
  const prevHome = process.env.HOME;
  const fakeHome = join(temp, 'home');
  const convScratch = join(fakeHome, '.gemini', 'antigravity', 'brain', '4e9f342d-0230-4650-8162-529590828658', 'scratch');
  const outsideFile = join(temp, 'secret.html');
  const repoRoot = join(temp, 'site-repo');
  const themeRoot = join(repoRoot, 'theme');
  await mkdir(convScratch, { recursive: true });
  await mkdir(join(themeRoot, 'src'), { recursive: true });
  await mkdir(join(repoRoot, '.audit'), { recursive: true });
  await writeFile(join(themeRoot, 'src', 'input.css'), '.sp-hero { padding-block: 2rem; }\n', 'utf8');
  await writeFile(outsideFile, '<main class="p-4"><h1>Outside</h1></main>', 'utf8');
  const scratchHtml = join(convScratch, 'live-home.html');
  await writeFile(scratchHtml, '<main class="sp-hero p-4"><h1>ServicePlus</h1></main>', 'utf8');
  const scratchSymlink = join(convScratch, 'leak.html');
  await symlink(outsideFile, scratchSymlink);
  const workspaceHtml = join(repoRoot, '.audit', 'page.html');
  await writeFile(workspaceHtml, '<main class="sp-hero p-4"><h1>Workspace</h1></main>', 'utf8');

  process.env.HOME = fakeHome;
  const server = createServer(repoRoot);
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'v232-scratch-test', version: '1.0.0' });
  await server.connect(st);
  await client.connect(ct);
  try {
    const scratchBatch = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: {
        filePaths: [scratchHtml],
        projectRoot: themeRoot,
        environment: 'html',
        stylePack: 'vega',
      },
    });
    assert.notEqual(scratchBatch.isError, true, JSON.stringify(scratchBatch));
    const scratchReport = JSON.parse(((scratchBatch.content as Array<{ text: string }>)[0]!).text) as {
      passedCount: number;
      averageScore: number;
    };
    assert.equal(scratchReport.passedCount, 1);
    assert.equal(scratchReport.averageScore, 100);

    const ceilingFallback = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: {
        filePaths: ['.audit/page.html'],
        projectRoot: themeRoot,
        environment: 'html',
        stylePack: 'vega',
      },
    });
    assert.notEqual(ceilingFallback.isError, true, JSON.stringify(ceilingFallback));
    const ceilingReport = JSON.parse(((ceilingFallback.content as Array<{ text: string }>)[0]!).text) as {
      passedCount: number;
      averageScore: number;
    };
    assert.equal(ceilingReport.passedCount, 1);
    assert.equal(ceilingReport.averageScore, 100);

    const symlinkErr = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePaths: [scratchSymlink] },
    });
    assert.equal(symlinkErr.isError, true);
    assert.match(JSON.stringify(symlinkErr), /Symlink files are not followed/);

    const traversalErr = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePaths: [join(convScratch, '..', 'logs', 'secret.html')] },
    });
    assert.equal(traversalErr.isError, true);
    assert.match(JSON.stringify(traversalErr), /filePath must stay within projectRoot/);

    const outsideErr = await client.callTool({
      name: 'basecoat_quality_inspector',
      arguments: { filePaths: [outsideFile] },
    });
    assert.equal(outsideErr.isError, true);
    assert.match(JSON.stringify(outsideErr), /filePath must stay within projectRoot/);
  } finally {
    if (prevHome === undefined) delete process.env.HOME;
    else process.env.HOME = prevHome;
    await client.close();
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
});

test('v2.3.2 CMS live-page mode (scope="main", cms=true, same-origin assets) eliminates WP false positives while preserving line numbers and real errors', () => {
  const wpHtml = [
    '<!DOCTYPE html><html lang="lt"><head>',
    '<link rel="canonical" href="https://www.serviceplus.lt/duk/">',
    '<link rel="stylesheet" href="https://www.serviceplus.lt/wp-content/themes/serviceplus/assets/app.css">',
    '<script src="https://www.serviceplus.lt/wp-includes/js/jquery/jquery.min.js"></script>',
    '<style id="global-styles-inline-css">a { text-decoration: underline; } button { border: 0; }</style>',
    '<script>fetch("https://www.serviceplus.lt/wp-json/wp/v2/posts");</script>',
    '</head><body>',
    '<div id="wpadminbar"><div>Admin</div></div>',
    '<main class="p-6 flex flex-col gap-6">',
    '  <h1 class="text-3xl font-semibold">DUK</h1>',
    '  <p>Galite naudoti fetch() arba API savo backend.</p>',
    '  <div class="gf_browser_chrome gform_wrapper" id="gform_wrapper_1">',
    '    <form id="gform_1"><div class="ginput_container"><input type="text"></div></form>',
    '  </div><!-- /.gform_wrapper -->',
    '  <section class="accordion" data-state="closed">',
    '    <details name="sp-duk" open><summary>Klausimas</summary><section>Atsakymas.</section></details>',
    '  </section>',
    '</main>',
    '<footer><script>window.Tawk_API = {};</script></footer>',
    '</body></html>',
  ].join('\n');

  const cmsReport = runQualityInspector(wpHtml, {
    stylePack: 'vega',
    environment: 'html',
    scope: 'main',
    cms: true,
    enforceFsm: true,
  });
  assert.equal(cmsReport.score, 100, JSON.stringify(cmsReport));
  assert.equal(cmsReport.summary.errors, 0);
  assert.equal(cmsReport.summary.warnings, 0);

  // Full document without scope="main" still allows same-origin canonical assets and WP core styles with cms=true
  const fullCmsReport = runQualityInspector(wpHtml, {
    stylePack: 'vega',
    environment: 'html',
    cms: true,
  });
  assert.equal(fullCmsReport.summary.errors, 0, JSON.stringify(fullCmsReport));

  // External CDN + author unlayered reset + real issue inside <main> keep exact 1-based line numbers
  const badWpHtml = [
    '<!DOCTYPE html><html><head>',
    '<link rel="canonical" href="https://www.serviceplus.lt/">',
    '<link rel="stylesheet" href="https://cdn.example.com/external.css">',
    '<style>button { color: red; }</style>',
    '</head><body>',
    '<main class="p-6">',
    '  <h1>Test</h1>',
    '  <button type="button" class="btn btn-lg">Broken</button>',
    '</main></body></html>',
  ].join('\n');

  const fullBad = validateComposition(badWpHtml, { cms: true });
  assert(fullBad.issues.some(i => i.rule === 'cdn-dependency'));
  assert(fullBad.issues.some(i => i.rule === 'unlayered-css-reset'));
  assert(!fullBad.issues.some(i => i.rule === 'runtime-network'));

  const scopedBad = runQualityInspector(badWpHtml, { scope: 'main', cms: true, stylePack: 'vega' });
  const invalidClassIssue = scopedBad.syntaxViolations.find(v => v.rule === 'invalid-basecoat-class');
  assert(invalidClassIssue, JSON.stringify(scopedBad));
  assert.equal(invalidClassIssue.line, 8);

  // Script runtime fetch() still errors when not in cms mode
  const scriptFetch = validateComposition('<main><p>Ok</p></main><script>fetch("/api/records");</script>');
  assert(scriptFetch.issues.some(i => i.rule === 'runtime-network'));
});

test('v2.3.2 native <details name> accordion and custom --slider-value range omit false JS warnings and adapt html vs astro guidance', () => {
  const nativeAccordionHtml = [
    '<main class="p-6">',
    '  <div class="accordion" data-state="closed">',
    '    <details name="sp-duk" open><summary>Q1</summary><section>A1</section></details>',
    '    <details name="sp-duk"><summary>Q2</summary><section>A2</section></details>',
    '  </div>',
    '</main>',
  ].join('\n');
  const nativeAccAudit = runQualityInspector(nativeAccordionHtml, { environment: 'html', stylePack: 'vega', enforceFsm: true });
  assert.equal(nativeAccAudit.score, 100, JSON.stringify(nativeAccAudit));
  assert.equal(nativeAccAudit.summary.warnings, 0);

  const customRangeHtml = [
    '<main class="p-6">',
    '  <label class="label" for="term">Term</label>',
    '  <input id="term" type="range" class="input w-full" min="12" max="60" value="36" />',
    '</main>',
    '<script>document.getElementById("term").style.setProperty("--slider-value", "50%");</script>',
  ].join('\n');
  const customRangeAudit = runQualityInspector(customRangeHtml, { environment: 'html', stylePack: 'vega' });
  assert.equal(customRangeAudit.score, 100, JSON.stringify(customRangeAudit));
  assert.equal(customRangeAudit.summary.warnings, 0);

  const bareAccordionHtml = '<div class="accordion" data-state="closed"><details><summary>Q</summary><section>A</section></details></div>';
  const htmlWarning = validateComposition(bareAccordionHtml, { environment: 'html' }).issues.find(i => i.rule === 'missing-js-module');
  assert(htmlWarning, 'bare accordion without name/data-multiple should still warn');
  assert(!htmlWarning.message.includes('Astro'), `HTML warning should not suggest Astro script: ${htmlWarning.message}`);

  const astroWarning = validateComposition(bareAccordionHtml, { environment: 'astro' }).issues.find(i => i.rule === 'missing-js-module');
  assert(astroWarning && astroWarning.message.includes('Astro'));
});

test('v2.3.2 get_rhythm_rules exposes requestedProfile, resolvedDensity, and approvedSpacingSteps within byte budget', async () => {
  const comfortableRes = await handleGetRhythmRules({ profile: 'comfortable', limit: 40 });
  assert.notEqual(comfortableRes.isError, true);
  const comfortablePayload = JSON.parse((comfortableRes.content[0] as { text: string }).text) as {
    rhythmRules: {
      profileFilter: string;
      requestedProfile?: string;
      resolvedDensity?: string;
      approvedSpacingSteps?: string[];
    };
  };
  assert.equal(comfortablePayload.rhythmRules.profileFilter, 'default');
  assert.equal(comfortablePayload.rhythmRules.requestedProfile, 'comfortable');
  assert.equal(comfortablePayload.rhythmRules.resolvedDensity, 'comfortable');
  assert.deepEqual(comfortablePayload.rhythmRules.approvedSpacingSteps, ['0', '2', '4', '6', '8', '12']);

  const miraRes = await handleGetRhythmRules({ profile: 'mira', family: 'spacing', limit: 1 });
  assert.notEqual(miraRes.isError, true);
  assert(Buffer.byteLength(JSON.stringify(miraRes), 'utf8') <= 1999);
  const miraPayload = JSON.parse((miraRes.content[0] as { text: string }).text) as {
    rhythmRules: {
      profileFilter: string;
      requestedProfile?: string;
      resolvedDensity?: string;
      approvedSpacingSteps?: string[];
    };
  };
  assert.equal(miraPayload.rhythmRules.profileFilter, 'default');
  assert.equal(miraPayload.rhythmRules.requestedProfile, 'mira');
  assert.equal(miraPayload.rhythmRules.resolvedDensity, 'compact');
  assert(miraPayload.rhythmRules.approvedSpacingSteps?.includes('1.5'));
});

test('v2.3.2 basecoat_setup_config supports wordpress/php with @tailwindcss/cli, @source, and bundleTip', () => {
  const wpCfg = runSetupConfig({
    framework: 'wordpress',
    stylePack: 'vega',
    components: ['button', 'card', 'accordion'],
  });
  assert.equal(wpCfg.framework, 'wordpress');
  assert(wpCfg.cssImports.includes('@import "basecoat-css/styles/vega";'));
  assert(wpCfg.frameworkSetup.includes('@tailwindcss/cli'));
  assert(wpCfg.frameworkSetup.includes('@source "../**/*.php";'));
  assert(wpCfg.bundleTip && wpCfg.bundleTip.includes('styles/vega'));

  const phpEnvCfg = runSetupConfig({ environment: 'php', stylePack: 'vega' });
  assert.equal(phpEnvCfg.framework, 'php');
  assert(phpEnvCfg.frameworkSetup.includes('@tailwindcss/cli'));
});

test('v2.3.2 btn-icon-data-attribute flags labeled .btn SVG missing data-icon and passes with inline-start or icon-only buttons', () => {
  const missingDataIcon = '<main class="p-6"><a href="/reg" class="btn" data-size="lg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0"/></svg>Registruoti</a></main>';
  const bad = runQualityInspector(missingDataIcon, { stylePack: 'vega', environment: 'html' });
  assert.equal(bad.score, 95, JSON.stringify(bad));
  assert.equal(bad.summary.warnings, 1);
  assert(bad.syntaxViolations.some(v => v.rule === 'btn-icon-data-attribute'));

  const withDataIcon = '<main class="p-6"><a href="/reg" class="btn" data-size="lg"><svg data-icon="inline-start" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0"/></svg>Registruoti</a></main>';
  const good = runQualityInspector(withDataIcon, { stylePack: 'vega', environment: 'html' });
  assert.equal(good.score, 100, JSON.stringify(good));
  assert.equal(good.summary.warnings, 0);

  const iconOnly = '<main class="p-6"><button type="button" class="btn" data-variant="outline" data-size="icon" aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0"/></svg></button></main>';
  const iconOnlyAudit = runQualityInspector(iconOnly, { stylePack: 'vega', environment: 'html' });
  assert.equal(iconOnlyAudit.score, 100, JSON.stringify(iconOnlyAudit));
  assert.equal(iconOnlyAudit.summary.warnings, 0);
});

test('v2.3.2 CLI --inspect scans .php templates and accepts --scope main --cms', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'basecoat-v232-cli-'));
  try {
    await mkdir(join(temp, 'theme'), { recursive: true });
    await writeFile(
      join(temp, 'theme', 'page-duk.php'),
      [
        '<!DOCTYPE html><html><head>',
        '<link rel="canonical" href="https://www.example.lt/duk/">',
        '<link rel="stylesheet" href="https://www.example.lt/wp-content/themes/sp/assets/app.css">',
        '<style id="global-styles-inline-css">button { border: 0; }</style>',
        '</head><body>',
        '<main class="p-6"><h1>DUK</h1><section class="accordion" data-state="closed"><details name="faq"><summary>Q</summary><section>A</section></details></section></main>',
        '</body></html>',
      ].join('\n'),
      'utf8',
    );
    const { stdout } = await execFileAsync(
      process.execPath,
      [serverBin, '--project-root', temp, '--inspect', join(temp, 'theme'), '--scope', 'main', '--cms', '--style-pack', 'vega'],
      { cwd: repoRootDir },
    );
    const parsed = JSON.parse(stdout) as { passedCount: number; failedCount: number; averageScore: number };
    assert.equal(parsed.passedCount, 1);
    assert.equal(parsed.failedCount, 0);
    assert.equal(parsed.averageScore, 100);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('scope main still counts classes and modules declared around <main>', () => {
  const page = [
    '<html><head>',
    '<style>.card-pricing { padding: 1rem; }</style>',
    '<script type="module">import "basecoat-css/basecoat";</script>',
    '</head><body>',
    '<main><h1>Prices</h1><div class="card-pricing">x</div><div class="tabs" data-state="active"></div><div class="popover" data-state="closed"></div></main>',
    '<footer><script type="module">import "basecoat-css/tabs"; document.querySelector(".card-footer-hook");</script>',
    '<script src="/js/popover.min.js"></script></footer>',
    '</body></html>',
  ].join('\n');
  for (const cms of [false, true]) {
    const options = { scope: 'main' as const, cms };
    assert.deepEqual(validateComposition(page, options).issues, []);
    const report = runQualityInspector(page, options);
    assert.deepEqual(report.syntaxViolations, []);
    assert.equal(report.score, 100);
  }
  // Lint rules still apply to <main> only.
  const outside = '<head><script src="https://cdn.example.net/a.js"></script></head><main><h1>x</h1></main><footer><div class="card border"></div></footer>';
  assert.deepEqual(validateComposition(outside, { scope: 'main' }).issues, []);
});
