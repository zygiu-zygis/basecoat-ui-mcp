// Author and maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { SERVER_VERSION } from '../src/server/version.js';
import { execFile } from 'node:child_process';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const execFileAsync = promisify(execFile);
const offlineFixture = fileURLToPath(new URL('./fixtures/offline.mjs', import.meta.url));

async function makeReadOnly(directory: string): Promise<void> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      await makeReadOnly(path);
      await chmod(path, 0o555);
    } else {
      await chmod(path, 0o444);
    }
  }
  await chmod(directory, 0o555);
}

async function makeWritable(directory: string): Promise<void> {
  await chmod(directory, 0o755);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      await makeWritable(path);
    } else {
      await chmod(path, 0o644);
    }
  }
}

async function copyProductionDependencies(packageRoot: string): Promise<void> {
  const queue = ['@modelcontextprotocol/sdk', 'zod'];
  const copied = new Set<string>();
  while (queue.length > 0) {
    const name = queue.shift()!;
    if (copied.has(name)) continue;
    const source = join(process.cwd(), 'node_modules', ...name.split('/'));
    const destination = join(packageRoot, 'node_modules', ...name.split('/'));
    try {
      const manifest = JSON.parse(await readFile(join(source, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
      };
      await mkdir(join(destination, '..'), { recursive: true });
      await cp(source, destination, { recursive: true });
      copied.add(name);
      for (const dependency of Object.keys({
        ...manifest.dependencies,
        ...manifest.optionalDependencies,
        ...manifest.peerDependencies,
      })) {
        queue.push(dependency);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

type PackReport = {
  filename: string;
  size?: number;
  unpackedSize?: number;
  entryCount?: number;
  files: Array<{ path: string; mode?: number }>;
};

function normalizePackReports(stdout: string): PackReport[] {
  const parsed = JSON.parse(stdout) as PackReport[] | Record<string, PackReport>;
  return Array.isArray(parsed) ? parsed : Object.values(parsed);
}

test('npm package contains runtime, snapshots, source contracts, and no workflow files', { timeout: 30_000 }, async () => {
  const { stdout } = await execFileAsync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: process.cwd(),
    maxBuffer: 4 * 1024 * 1024,
  });
  const reports = normalizePackReports(stdout);
  assert.equal(reports.length, 1);
  const paths = new Set(reports[0]!.files.map(file => file.path));
  const stdioEntry = reports[0]!.files.find(file => file.path === 'dist/server/stdio.js');
  assert(stdioEntry, 'package is missing dist/server/stdio.js');
  assert(stdioEntry.mode !== undefined && (stdioEntry.mode & 0o111) !== 0, 'dist/server/stdio.js must have executable mode');
  for (const required of [
    'dist/server/stdio.js',
    'src/registry/components.json',
    'src/macros/registry.snapshot.json',
    'src/semantics/semantics.snapshot.json',
    'templates/cursor/basecoat-designer.mdc',
    '.claude/rules/basecoat.md',
    '.claude-plugin/plugin.json',
    '.cursor-plugin/plugin.json',
    'skills/basecoat/SKILL.md',
    'README.md',
    'ARCHITECTURE.md',
    'LICENSE',
    'package.json',
    'server.json',
  ]) {
    assert(paths.has(required), `package is missing ${required}`);
  }
  assert(reports[0]!.size !== undefined && reports[0]!.size <= 1_600_000, `tarball size ${reports[0]!.size} exceeds 1.6 MB budget`);
  assert(reports[0]!.unpackedSize !== undefined && reports[0]!.unpackedSize <= 12_000_000, `unpacked size ${reports[0]!.unpackedSize} exceeds 12 MB budget`);
  for (const forbidden of [
    'scripts/',
    'tests/',
    'tsconfig.json',
    'tsconfig.check.json',
    '.claude/settings',
    '.claude/agents/',
    '.claude/rules/mcp-pitfalls.md',
    '.claude/rules/session-project-binding.md',
    '.claude/rules/neuledge-tech-stack.md',
    '.mcp.json',
    '.openviking/',
    'dist/data/catalog/charts-catalog.json',
    'dist/data/catalog/component-stacks.json',
    'dist/data/catalog/creative-principles.json',
    'dist/data/catalog/page-architectures.json',
    'src/macros/authoring/',
  ]) {
    assert([...paths].every(path => !path.startsWith(forbidden)), `development or private path must not ship: ${forbidden}`);
  }
  assert([...paths].every(path => !path.startsWith('.github/workflows/')));
  assert([...paths].every(path => !path.startsWith('tests/fixtures/offline-dashboard/') && !path.startsWith('tmp/')), 'local probe or scratch files must not ship');

  const { stdout: trackedOut } = await execFileAsync('git', ['ls-files'], {
    cwd: process.cwd(),
    maxBuffer: 2 * 1024 * 1024,
  });
  for (const tracked of trackedOut.split('\n').map(line => line.trim()).filter(Boolean)) {
    assert(
      tracked !== '.claude/settings.json' &&
        tracked !== '.claude/settings.local.json' &&
        tracked !== '.mcp.json' &&
        !tracked.startsWith('.openviking/'),
      `private workstation file must remain untracked: ${tracked}`,
    );
  }
});

test('packed MCP bin starts offline from a read-only installed package tree', { timeout: 60_000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), 'basecoat-installed-'));
  const packageRoot = join(temp, 'package');
  const hostRoot = join(temp, 'host-project');
  let client: Client | undefined;
  try {
    const { stdout } = await execFileAsync(
      'npm',
      ['pack', '--json', '--ignore-scripts', '--pack-destination', temp],
      { cwd: process.cwd(), maxBuffer: 4 * 1024 * 1024 },
    );
    const reports = normalizePackReports(stdout);
    assert.equal(reports.length, 1);
    await execFileAsync('tar', ['-xzf', join(temp, reports[0]!.filename), '-C', temp]);
    const extractedStdio = await stat(join(packageRoot, 'dist', 'server', 'stdio.js'));
    assert((extractedStdio.mode & 0o111) !== 0, 'extracted dist/server/stdio.js must preserve executable mode');
    await copyProductionDependencies(packageRoot);
    await mkdir(hostRoot);
    await makeReadOnly(packageRoot);

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        '--import',
        offlineFixture,
        join(packageRoot, 'dist', 'server', 'stdio.js'),
        '--project-root',
        hostRoot,
      ],
      cwd: hostRoot,
      stderr: 'pipe',
    });
    let stderr = '';
    transport.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    client = new Client({ name: 'packed-package-contract-test', version: '1.0.0' });
    await client.connect(transport);
    assert.equal(client.getServerVersion()?.name, 'basecoat-ui-mcp');
    assert.equal(client.getServerVersion()?.version, SERVER_VERSION);
    const { tools } = await client.listTools();
    const toolNames = tools.map(tool => tool.name).sort();
    assert.deepEqual(toolNames, [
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
    ]);
    for (const tool of tools) {
      assert(tool.annotations, `${tool.name} missing annotations`);
      assert.equal(tool.annotations?.openWorldHint, false, `${tool.name} must stay closed-world`);
    }

    const { resources } = await client.listResources();
    const resourceUris = new Set(resources.map(resource => resource.uri));
    for (const required of [
      'basecoat://design/rhythm',
      'basecoat://design/theming',
      'basecoat://integration/frameworks',
      'basecoat://project/context',
      'basecoat://skills/core',
      'basecoat://skills/dashboard',
      'basecoat://skills/charts',
      'basecoat://skills/files/basecoat/rules/styling.md',
    ]) {
      assert(resourceUris.has(required), `packed resource missing: ${required}`);
    }
    assert(resources.length >= 104, `expected at least 104 packed resources, got ${resources.length}`);

    const rhythm = await client.callTool({
      name: 'get_rhythm_rules',
      arguments: { profile: 'default', family: 'spacing', limit: 1 },
    });
    assert.notEqual(rhythm.isError, true);
    assert(Buffer.byteLength(JSON.stringify(rhythm), 'utf8') <= 1999);

    const fsm = await client.callTool({
      name: 'get_fsm_recipe',
      arguments: { recipe: 'dialog', section: 'states', limit: 1 },
    });
    assert.notEqual(fsm.isError, true);
    assert(Buffer.byteLength(JSON.stringify(fsm), 'utf8') <= 1999);

    const begin = await client.callTool({
      name: 'begin_design',
      arguments: {
        designId: 'packed-smoke',
        profile: 'app-default',
        operationId: 'op-packed-begin',
      },
    });
    assert.notEqual(begin.isError, true);
    assert(Buffer.byteLength(JSON.stringify(begin), 'utf8') <= 1999);

    const validate = await client.callTool({
      name: 'validate_composition',
      arguments: {
        code: '<main class="p-4"><h1>Packed</h1></main>',
        semanticProfile: 'default',
      },
    });
    assert.notEqual(validate.isError, true);

    const packageEntries = await readdir(packageRoot);
    assert(!packageEntries.includes('.basecoat'), 'installed package tree must stay free of designer writes');
    const hostEntries = await readdir(hostRoot);
    assert(hostEntries.includes('.basecoat'), 'mutations must write only under the configured project root');

    assert.equal(stderr, '');
  } finally {
    await client?.close().catch(() => undefined);
    await makeWritable(packageRoot).catch(() => undefined);
    await rm(temp, { recursive: true, force: true });
  }
});
