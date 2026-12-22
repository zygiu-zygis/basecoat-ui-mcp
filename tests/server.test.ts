import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer, inferEnvironmentFromPath } from '../src/server/index.js';
import { SERVER_VERSION } from '../src/server/version.js';
import { runComponentSyntax } from '../src/tools/component-syntax.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  version: string;
  mcpName?: string;
};
const serverManifest = JSON.parse(readFileSync(join(root, 'server.json'), 'utf8')) as {
  name: string;
  version: string;
  description: string;
  packages?: Array<{ identifier: string; version: string }>;
};

test('server version matches package.json', () => {
  assert.equal(SERVER_VERSION, packageJson.version);
});

test('server.json aligns with package metadata for MCP registry', () => {
  assert.equal(serverManifest.name, packageJson.mcpName);
  assert.equal(serverManifest.version, packageJson.version);
  assert(serverManifest.description.length <= 100, 'MCP Registry rejects descriptions over 100 characters');
  const npmPackage = serverManifest.packages?.[0];
  assert(npmPackage);
  assert.equal(npmPackage.identifier, '@intellmedia/basecoat-ui-mcp');
  assert.equal(npmPackage.version, packageJson.version);
});

test('component_syntax state "disabled" disables every control, not only the root tag', () => {
  const usable: string[] = [];
  const { components } = runComponentSyntax({}) as { components: string[] };
  for (const component of components) {
    const { markup } = runComponentSyntax({ component, state: 'disabled' }) as { markup: string };
    for (const [tag] of markup.replace(/<script\b[\s\S]*?<\/script>/g, '').matchAll(/<(?:button|input|select|textarea)\b[^>]*>/g)) {
      if (!/\sdisabled(?=[\s=/>])/.test(tag)) usable.push(`${component}: ${tag.slice(0, 50)}`);
    }
  }
  assert.deepEqual(usable.slice(0, 5), [], `${usable.length} controls stay usable`);
});

test('.vue and .svelte files are not treated as React modules', async () => {
  const code = '<template>\n<main>\n  <Button>Go</Button>\n</main>\n</template>';
  const server = createServer(root);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'server-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    for (const filePath of ['page.vue', 'page.svelte']) {
      const res = await client.callTool({ name: 'basecoat_quality_inspector', arguments: { files: [{ filePath, code }] } });
      const text = (res.content as Array<{ text: string }>)[0]!.text;
      assert(!text.includes('react-runtime'), `${filePath}: ${text.slice(0, 200)}`);
    }
  } finally {
    await client.close();
    await server.close();
  }
  assert.equal(inferEnvironmentFromPath('A.VUE'), 'vue');
  assert.equal(inferEnvironmentFromPath('a.svelte'), 'svelte');
});

test('--inspect exits 1 for a failing single file and for failing stdin', () => {
  const bad = '<div class="btn-primary bg-opacity-50"><img src="a.png"><button></button></div>';
  const dir = mkdtempSync(join(tmpdir(), 'basecoat-inspect-'));
  try {
    const file = join(dir, 'bad.html');
    writeFileSync(file, bad);
    const run = (target: string, input?: string) =>
      spawnSync(process.execPath, ['--import', 'tsx', join(root, 'src/server/stdio.ts'), '--project-root', dir, '--inspect', target], {
        cwd: root,
        input,
        encoding: 'utf8',
      });
    for (const result of [run(file), run('-', bad)]) {
      assert.equal(JSON.parse(result.stdout).passed, false, result.stderr);
      assert.equal(result.status, 1);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
