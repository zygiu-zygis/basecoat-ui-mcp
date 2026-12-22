// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registry } from '../src/registry/index.js';
import { createServer } from '../src/server/index.js';
import { runComponentSyntax } from '../src/tools/component-syntax.js';

const serverPath = fileURLToPath(new URL('../dist/server/stdio.js', import.meta.url));
const offlineFixture = fileURLToPath(new URL('./fixtures/offline.mjs', import.meta.url));

test('MCP resources protocol: lists and reads skills vault resources and baseline docs', { timeout: 30_000 }, async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', offlineFixture, serverPath],
    stderr: 'pipe',
  });

  const client = new Client({ name: 'basecoat-resources-test', version: '1.0.0' });

  try {
    await client.connect(transport);

    // 1. Test resources/list
    const { resources } = await client.listResources();
    assert(Array.isArray(resources), 'resources must be an array');
    assert(resources.length >= 95, `expected at least 95 resources, got ${resources.length}`);

    const uris = new Set(resources.map(r => r.uri));

    // Assert baseline design & integration resources
    const baselineResources = [
      'basecoat://design/rhythm',
      'basecoat://design/theming',
      'basecoat://integration/frameworks',
      'basecoat://project/context',
    ];
    for (const uri of baselineResources) {
      assert(uris.has(uri), `baseline resource missing: ${uri}`);
    }

    // Assert top-level skill resources
    const topLevelSkills = [
      'basecoat://skills/core',
      'basecoat://skills/dashboard',
      'basecoat://skills/charts',
    ];
    for (const uri of topLevelSkills) {
      assert(uris.has(uri), `top-level skill resource missing: ${uri}`);
      const entry = resources.find(r => r.uri === uri)!;
      assert.equal(entry.mimeType, 'text/markdown');
    }

    // Assert individual skill file resources
    const sampleFiles = [
      'basecoat://skills/files/basecoat/rules/styling.md',
      'basecoat://skills/files/basecoat/rules/composition.md',
      'basecoat://skills/files/basecoat/components/button.md',
      'basecoat://skills/files/basecoat/components/dialog.md',
      'basecoat://skills/files/basecoat-dashboard/SKILL.md',
      'basecoat://skills/files/basecoat-dashboard/block-patterns/sidebars.md',
      'basecoat://skills/files/basecoat-charts/SKILL.md',
      'basecoat://skills/files/basecoat-charts/area.md',
    ];
    for (const uri of sampleFiles) {
      assert(uris.has(uri), `individual skill file resource missing: ${uri}`);
      const entry = resources.find(r => r.uri === uri)!;
      assert.equal(entry.mimeType, 'text/markdown');
    }

    // 2. Test resources/read across top-level skills
    const core = await client.readResource({ uri: 'basecoat://skills/core' });
    assert.equal(core.contents.length, 1);
    assert.equal(core.contents[0]?.mimeType, 'text/markdown');
    assert(typeof (core.contents[0] as { text?: string }).text === 'string');
    assert((core.contents[0] as { text: string }).text.length > 200);

    const dashboard = await client.readResource({ uri: 'basecoat://skills/dashboard' });
    assert.equal(dashboard.contents.length, 1);
    assert.equal(dashboard.contents[0]?.mimeType, 'text/markdown');
    assert((dashboard.contents[0] as { text: string }).text.length > 200);

    const charts = await client.readResource({ uri: 'basecoat://skills/charts' });
    assert.equal(charts.contents.length, 1);
    assert.equal(charts.contents[0]?.mimeType, 'text/markdown');
    assert((charts.contents[0] as { text: string }).text.length > 200);

    // 3. Test resources/read across individual files
    const stylingRule = await client.readResource({ uri: 'basecoat://skills/files/basecoat/rules/styling.md' });
    assert.equal(stylingRule.contents.length, 1);
    assert.equal(stylingRule.contents[0]?.mimeType, 'text/markdown');
    assert((stylingRule.contents[0] as { text: string }).text.includes('Semantic Tokens Only'));

    const buttonDoc = await client.readResource({ uri: 'basecoat://skills/files/basecoat/components/button.md' });
    assert.equal(buttonDoc.contents.length, 1);
    assert.equal(buttonDoc.contents[0]?.mimeType, 'text/markdown');
    assert((buttonDoc.contents[0] as { text: string }).text.length > 100);

    // 4. Test baseline resource read
    const rhythm = await client.readResource({ uri: 'basecoat://design/rhythm' });
    assert.equal(rhythm.contents.length, 1);
    assert((rhythm.contents[0] as { text: string }).text.includes('gap-'));

    // 5. Test resource templates and catalog shards
    const { resourceTemplates } = await client.listResourceTemplates();
    const templateUris = new Set(resourceTemplates.map(t => t.uriTemplate));
    for (const requiredTemplate of [
      'basecoat://skills/components/{id}',
      'basecoat://skills/files/{path}',
      'basecoat://skills/{id}',
      'basecoat://design/{topic}',
      'basecoat://catalog/{name}',
    ]) {
      assert(templateUris.has(requiredTemplate), `missing template: ${requiredTemplate}`);
    }

    const buttonSkill = await client.readResource({ uri: 'basecoat://skills/components/button' });
    assert((buttonSkill.contents[0] as { text: string }).text.length > 100);

    const catalogComponents = await client.readResource({ uri: 'basecoat://catalog/components' });
    assert((catalogComponents.contents[0] as { text: string }).text.includes('button'));

    await assert.rejects(
      () => client.readResource({ uri: 'basecoat://skills/components/buton' }),
      /Did you mean/i,
    );
  } finally {
    await client.close();
  }
});

test('every component_syntax skillUri is a readable resource, composites included', { timeout: 30_000 }, async () => {
  const server = createServer(process.cwd());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'basecoat-skill-uri-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    for (const component of [...registry.index.map(c => c.id), 'metric-card', 'sidebar-shell', 'data-table']) {
      const { skillUri } = runComponentSyntax({ component });
      const { contents } = await client.readResource({ uri: skillUri });
      assert(contents.length > 0, `${component}: ${skillUri}`);
    }
  } finally {
    await client.close();
    await server.close();
  }
});
