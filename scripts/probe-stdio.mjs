#!/usr/bin/env node

/**
 * 11-gate blind-consumer MCP stdio probe for @intellmedia/basecoat-ui-mcp.
 * Runs offline against dist/server/stdio.js (or an explicit path arg) with zero repo writes.
 *
 * Usage: node scripts/probe-stdio.mjs [path-to-stdio.js]
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET_ARG = process.argv[2];
const STDIO_PATH = TARGET_ARG ? resolve(TARGET_ARG) : join(REPO_ROOT, 'dist/server/stdio.js');
const OFFLINE_FIXTURE = join(REPO_ROOT, 'tests/fixtures/offline.mjs');

const require = createRequire(join(REPO_ROOT, 'package.json'));
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

const CANONICAL_22_TOOLS = [
  'apply_design_patch',
  'basecoat_component_syntax',
  'basecoat_compose_stack',
  'basecoat_creative_director',
  'basecoat_get_chart_blueprint',
  'basecoat_list_charts',
  'basecoat_page_architect',
  'basecoat_quality_inspector',
  'basecoat_rules_enforcer',
  'basecoat_setup_config',
  'begin_design',
  'get_component_details',
  'get_component_html',
  'get_design_context',
  'get_fsm_recipe',
  'get_macro_block',
  'get_rhythm_rules',
  'search_components',
  'search_macro_blocks',
  'validate_composition',
  'validate_design',
  'validate_markup',
];

const NEW_BASECOAT_145_COMPONENTS = [
  'attachment',
  'bubble',
  'code-block',
  'direction',
  'marker',
  'message',
  'message-scroller',
  'questionnaire',
  'trace',
];

const EXTRA_AUDITED_COMPONENTS = ['sheet', 'carousel'];
const results = [];

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail: detail ?? null });
  } catch (err) {
    results.push({
      name,
      status: 'FAIL',
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

function textOf(res) {
  assert(res && Array.isArray(res.content) && res.content.length > 0, 'Empty tool result content');
  const first = res.content[0];
  assert.equal(first.type, 'text', `Expected text content block, got ${first.type}`);
  return String(first.text);
}

function parseJsonText(res) {
  return JSON.parse(textOf(res));
}

async function run() {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));

  await check('executable-bit-stdio', () => {
    assert(existsSync(STDIO_PATH), `Missing ${STDIO_PATH}`);
    const st = statSync(STDIO_PATH);
    const perm = st.mode & 0o777;
    assert((st.mode & 0o111) !== 0, `${STDIO_PATH} not executable (mode 0o${perm.toString(8)})`);
    return `mode=0o${perm.toString(8)}`;
  });

  await check('stale-strings-and-paths', () => {
    const filesToScan = [
      'README.md',
      'server.json',
      '.claude-plugin/plugin.json',
      '.cursor-plugin/plugin.json',
    ];
    const stalePatterns = [
      { label: '1.8.0', regex: /\b1\.8\.0\b/g },
      { label: '1.0.2', regex: /\b1\.0\.2\b/g },
      { label: '57 components', regex: /57\s+components/gi },
    ];
    const issues = [];

    for (const rel of filesToScan) {
      const full = join(REPO_ROOT, rel);
      if (!existsSync(full)) {
        issues.push(`Missing file: ${rel}`);
        continue;
      }
      const content = readFileSync(full, 'utf8');
      for (const pat of stalePatterns) {
        if (pat.regex.test(content)) {
          issues.push(`${rel} contains stale "${pat.label}"`);
        }
      }
    }

    for (const pluginRel of ['.claude-plugin/plugin.json', '.cursor-plugin/plugin.json']) {
      const full = join(REPO_ROOT, pluginRel);
      if (!existsSync(full)) continue;
      const manifest = JSON.parse(readFileSync(full, 'utf8'));
      for (const field of ['rules', 'skills']) {
        const list = Array.isArray(manifest[field]) ? manifest[field] : [];
        for (const target of list) {
          if (!existsSync(join(REPO_ROOT, target))) {
            issues.push(`${pluginRel} ${field} missing path: ${target}`);
          }
        }
      }
    }

    const readmePath = join(REPO_ROOT, 'README.md');
    if (existsSync(readmePath)) {
      const readme = readFileSync(readmePath, 'utf8');
      const strippedReadme = readme.replace(/```[\s\S]*?```/g, '');
      const linkTargets = [];
      for (const match of strippedReadme.matchAll(/(?:src|href)="([^"]+)"/g)) {
        linkTargets.push(match[1]);
      }
      for (const match of strippedReadme.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
        linkTargets.push(match[1]);
      }
      for (const target of linkTargets) {
        if (
          target.startsWith('http://') ||
          target.startsWith('https://') ||
          target.startsWith('#') ||
          target.startsWith('mailto:')
        ) {
          continue;
        }
        const cleanPath = target.split('#')[0].split('?')[0];
        if (cleanPath && !existsSync(join(REPO_ROOT, cleanPath))) {
          issues.push(`README.md broken relative link: ${target}`);
        }
      }
    }

    assert.equal(issues.length, 0, issues.join('; '));
    return `scanned=${filesToScan.length} files, 0 stale/broken`;
  });

  const tempRoot = await mkdtemp(join(tmpdir(), 'basecoat-probe-'));
  const projectRoot = join(tempRoot, 'host-app');
  await mkdir(projectRoot, { recursive: true });
  await writeFile(join(projectRoot, 'DESIGN.md'), '# Probe Host App\nMinimalist Kanso UI.\n');

  const isJsEntry = STDIO_PATH.endsWith('.js') || STDIO_PATH.endsWith('.mjs') || STDIO_PATH.endsWith('.ts');
  const transport = new StdioClientTransport({
    command: isJsEntry ? process.execPath : STDIO_PATH,
    args: isJsEntry
      ? ['--import', OFFLINE_FIXTURE, STDIO_PATH, '--project-root', projectRoot]
      : ['--project-root', projectRoot],
    cwd: tempRoot,
    stderr: 'pipe',
  });

  let stderr = '';
  transport.stderr?.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const client = new Client({ name: 'antigravity-client', version: '1.0.0' });

  try {
    await check('mcp-connect-offline-client', async () => {
      await client.connect(transport);
      const sv = client.getServerVersion();
      assert.equal(sv?.name, 'basecoat-ui-mcp');
      assert.equal(sv?.version, pkg.version, `Server version ${sv?.version} != package.json ${pkg.version}`);
      return `${sv?.name}@${sv?.version}`;
    });

    await check('list-tools-canonical-22', async () => {
      const { tools } = await client.listTools();
      const names = tools.map((t) => t.name).sort();
      assert.equal(tools.length, 22, `Expected 22 tools, got ${tools.length}: ${names.join(', ')}`);
      assert.deepEqual(names, CANONICAL_22_TOOLS);
      for (const t of tools) {
        assert.equal(
          t.annotations?.openWorldHint,
          false,
          `Tool ${t.name} openWorldHint=${t.annotations?.openWorldHint}`,
        );
      }
      return '22 canonical tools, all openWorldHint=false';
    });

    await check('call-tool-empty-catalogs', async () => {
      const emptyTools = [
        'get_component_details',
        'get_component_html',
        'search_components',
        'search_macro_blocks',
        'list_blocks',
        'basecoat_list_charts',
        'list_charts',
        'basecoat_setup_config',
        'setup_config',
        'basecoat_page_architect',
        'get_page_architect',
        'basecoat_rules_enforcer',
        'enforce_rules',
        'basecoat_creative_director',
        'get_creative_direction',
        'get_design_context',
        'get_rhythm_rules',
      ];
      for (const name of emptyTools) {
        const res = await client.callTool({ name, arguments: {} });
        assert(!res.isError, `${name}({}) returned isError: ${textOf(res)}`);
        const txt = textOf(res);
        assert(txt.length > 0, `${name}({}) returned empty text`);
        JSON.parse(txt);
      }
      return `${emptyTools.length} empty {} catalog calls succeeded`;
    });

    await check('call-tool-aliases', async () => {
      const chartsRes = await client.callTool({ name: 'list_charts', arguments: {} });
      assert(!chartsRes.isError, `list_charts failed: ${textOf(chartsRes)}`);
      const chartsData = parseJsonText(chartsRes);
      const firstChartId = chartsData?.charts?.[0]?.id ?? 'area-default';

      const aliasCalls = [
        ['get_chart_blueprint', { chartId: firstChartId }],
        ['get_page_architect', { query: 'dashboard' }],
        ['enforce_rules', { query: 'button' }],
        ['get_creative_direction', { query: 'kanso' }],
        ['get_component_syntax', { component: 'button' }],
        ['inspect_quality', { code: '<button class="btn">Save</button>' }],
        ['compose_stack', { shellId: 'sidebar-01' }],
        ['setup_config', { framework: 'astro' }],
        ['list_blocks', { query: 'sidebar' }],
        ['get_design_rules', {}],
        ['basecoat_search_components', { query: 'button' }],
        ['basecoat_get_component_details', { id: 'button' }],
        ['basecoat_get_component_html', { id: 'card' }],
        ['basecoat_validate_composition', { code: '<button class="btn">Ok</button>' }],
        ['basecoat_validate_markup', { html: '<button class="btn">Ok</button>' }],
        ['basecoat_search_macro_blocks', {}],
        ['basecoat_get_design_context', {}],
        ['basecoat_get_rhythm_rules', {}],
        ['basecoat_get_fsm_recipe', { recipe: 'dialog' }],
      ];

      for (const [name, args] of aliasCalls) {
        const res = await client.callTool({ name, arguments: args });
        assert(!res.isError, `Alias ${name} failed: ${textOf(res)}`);
      }
      return `${aliasCalls.length} alias calls succeeded`;
    });

    await check('call-tool-did-you-mean-errors', async () => {
      const typoCases = [
        ['get_component_details', { compnentId: 'button' }],
        ['search_components', { qury: 'card' }],
        ['validate_composition', { cod: '<button class="btn">x</button>' }],
        ['basecoat_quality_inspector', { makrup: '<button class="btn">x</button>' }],
        ['basecoat_get_chart_blueprint', { chrtId: 'area-default' }],
      ];
      for (const [name, args] of typoCases) {
        const res = await client.callTool({ name, arguments: args });
        const txt = textOf(res);
        assert.equal(res.isError, true, `${name} with typo ${JSON.stringify(args)} did not return isError:true -> ${txt}`);
        assert.match(txt, /Did you mean/i, `${name} typo error missing "Did you mean": ${txt}`);
      }

      const emptyValidate = await client.callTool({ name: 'validate_composition', arguments: {} });
      assert.equal(emptyValidate.isError, true, 'validate_composition({}) must return isError:true');
      return `${typoCases.length} Did-You-Mean + 1 omitted-required checks passed`;
    });

    await check('prompts-list-and-get', async () => {
      const { prompts } = await client.listPrompts();
      const names = new Set(prompts.map((p) => p.name));
      for (const required of ['build_page', 'audit_markup', 'build_agent_chat']) {
        assert(names.has(required), `Missing prompt: ${required}`);
      }

      const p1 = await client.getPrompt({
        name: 'build_page',
        arguments: { pageType: 'dashboard', stylePack: 'vega', density: 'comfortable' },
      });
      assert(p1.messages?.length >= 1, 'build_page returned no messages');

      const p2 = await client.getPrompt({
        name: 'audit_markup',
        arguments: { markup: '<div class="card"><button class="btn">Action</button></div>' },
      });
      assert(p2.messages?.length >= 1, 'audit_markup returned no messages');

      const p3 = await client.getPrompt({
        name: 'build_agent_chat',
        arguments: { features: 'trace,code-block,attachment,questionnaire' },
      });
      assert(p3.messages?.length >= 1, 'build_agent_chat returned no messages');

      return '3 prompts listed & fetched';
    });

    await check('resource-templates-and-read', async () => {
      const { resourceTemplates } = await client.listResourceTemplates();
      assert(Array.isArray(resourceTemplates) && resourceTemplates.length >= 2, 'Expected resourceTemplates >= 2');
      const templates = resourceTemplates.map((t) => t.uriTemplate);
      assert(
        templates.some((t) => t.includes('basecoat://skills/components/')),
        `Missing component skill template in: ${templates.join(', ')}`,
      );
      assert(
        templates.some((t) => t.includes('basecoat://catalog/')),
        `Missing catalog template in: ${templates.join(', ')}`,
      );

      const traceDoc = await client.readResource({ uri: 'basecoat://skills/components/trace' });
      const traceText = traceDoc.contents?.[0]?.text ?? '';
      assert(traceText.length > 50, 'trace skill resource unexpectedly short');
      assert(/trace/i.test(traceText), 'trace skill resource does not mention trace');

      const catalog = await client.readResource({ uri: 'basecoat://catalog/components' });
      const catalogText = catalog.contents?.[0]?.text ?? '';
      assert(catalogText.length > 200, 'catalog/components unexpectedly short');
      for (const id of NEW_BASECOAT_145_COMPONENTS) {
        assert(catalogText.includes(id), `basecoat://catalog/components missing ${id}`);
      }

      let unknownErr = '';
      try {
        await client.readResource({ uri: 'basecoat://skills/components/trcae' });
      } catch (err) {
        unknownErr = err instanceof Error ? err.message : String(err);
      }
      assert(unknownErr.length > 0, 'Unknown URI basecoat://skills/components/trcae did not error');
      assert.match(
        unknownErr,
        /Did you mean|suggest|trace|Unknown/i,
        `Unknown URI error lacks suggestion: ${unknownErr}`,
      );

      return `${resourceTemplates.length} templates, trace + catalog read, unknown URI rejected with hint`;
    });

    await check('basecoat-145-components-and-byte-budget', async () => {
      const targets = [...NEW_BASECOAT_145_COMPONENTS, ...EXTRA_AUDITED_COMPONENTS];
      let maxBytes = 0;

      for (const id of targets) {
        for (const env of ['html', 'astro']) {
          const res = await client.callTool({
            name: 'get_component_details',
            arguments: { id, environment: env },
          });
          assert(!res.isError, `get_component_details(${id}, ${env}) error: ${textOf(res)}`);
          const txt = textOf(res);
          const bytes = Buffer.byteLength(txt, 'utf8');
          if (bytes > maxBytes) maxBytes = bytes;
          assert(bytes <= 1999, `get_component_details(${id}, ${env}) exceeded 1999 bytes: ${bytes}`);
          const parsed = JSON.parse(txt);
          assert.equal(parsed.id, id, `Expected id=${id}, got ${parsed.id}`);
        }

        const syntaxRes = await client.callTool({
          name: 'basecoat_component_syntax',
          arguments: { component: id, environment: 'html' },
        });
        assert(!syntaxRes.isError, `basecoat_component_syntax(${id}) error: ${textOf(syntaxRes)}`);
        const syntaxParsed = parseJsonText(syntaxRes);
        assert.equal(
          syntaxParsed.skillUri,
          `basecoat://skills/components/${id}`,
          `Missing/wrong skillUri for ${id}: ${syntaxParsed.skillUri}`,
        );
      }

      return `${targets.length} components x (html,astro,syntax) passed, maxBytes=${maxBytes} <= 1999`;
    });

    await check('offline-no-network-stderr', () => {
      assert(!stderr.includes('OFFLINE_NETWORK_ATTEMPT'), `Network attempt detected in stderr: ${stderr}`);
      return 'zero network attempts';
    });
  } finally {
    await client.close().catch(() => {});
    await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  const summary = {
    repoRoot: REPO_ROOT,
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    results,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
