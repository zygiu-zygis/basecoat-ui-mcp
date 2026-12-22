// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CANONICAL_TOOLS, createServer, PROMPTS, RESOURCE_TEMPLATES } from '../src/server/index.js';
import { DEFAULT_STAGE_MAX_BYTES, MAX_DETAIL_BYTES, toMCPJsonText } from '../src/tools/budget.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkTsFiles(full));
    else if (full.endsWith('.ts')) out.push(full);
  }
  return out;
}

test('MCP prompts, resource templates, non-test client ListTools, and stage budget work end-to-end', async () => {
  const server = createServer(root);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  // Deliberately non-test clientInfo.name to prove zero clientName test-detection hacks remain.
  const client = new Client({ name: 'antigravity-desktop', version: '1.9.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 22);
    assert.deepEqual(tools.map(t => t.name).sort(), [...CANONICAL_TOOLS].sort());
    for (const t of tools) {
      assert.equal(t.annotations?.openWorldHint, false);
      assert(!t.description?.includes('57 '), `Stale count 57 in ${t.name}: ${t.description}`);
    }

    // Prompts
    const { prompts } = await client.listPrompts();
    assert.deepEqual(
      prompts.map(p => p.name).sort(),
      PROMPTS.map(p => p.name).sort(),
    );

    const buildPage = await client.getPrompt({
      name: 'build_page',
      arguments: { pageType: 'dashboard', stylePack: 'nova', density: 'compact' },
    });
    assert.equal(buildPage.messages.length, 1);
    const buildText = (buildPage.messages[0]!.content as { text: string }).text;
    assert.match(buildText, /dashboard/);
    assert.match(buildText, /nova/);
    assert.match(buildText, /compact/);

    const auditMarkup = await client.getPrompt({
      name: 'audit_markup',
      arguments: { markup: '<div class="card">Hello</div>', densityProfile: 'compact' },
    });
    assert.match((auditMarkup.messages[0]!.content as { text: string }).text, /basecoat_quality_inspector/);

    const agentChat = await client.getPrompt({
      name: 'build_agent_chat',
      arguments: {},
    });
    const chatText = (agentChat.messages[0]!.content as { text: string }).text;
    for (const primitive of [
      'message-scroller',
      'message',
      'bubble',
      'trace',
      'code-block',
      'attachment',
      'questionnaire',
      'marker',
    ]) {
      assert(chatText.includes(primitive), `build_agent_chat missing ${primitive}`);
    }

    await assert.rejects(() => client.getPrompt({ name: 'missing_prompt' }));
    await assert.rejects(() => client.getPrompt({ name: 'build_page', arguments: {} }));
    await assert.rejects(() => client.getPrompt({ name: 'audit_markup', arguments: {} }));

    // Resource templates & dynamic reads
    const { resourceTemplates } = await client.listResourceTemplates();
    assert.deepEqual(
      resourceTemplates.map(t => t.uriTemplate),
      RESOURCE_TEMPLATES.map(t => t.uriTemplate),
    );

    const dialogSkill = await client.readResource({ uri: 'basecoat://skills/components/dialog' });
    assert((dialogSkill.contents[0] as { text: string }).text.includes('dialog'));

    const catalogRules = await client.readResource({ uri: 'basecoat://catalog/rules' });
    assert((catalogRules.contents[0] as { text: string }).text.includes('TW4-01'));

    const catalogStacks = await client.readResource({ uri: 'basecoat://catalog/stacks' });
    assert((catalogStacks.contents[0] as { text: string }).text.includes('sidebar-01'));

    await assert.rejects(() => client.readResource({ uri: 'basecoat://skills/files/../package.json' }));
    await assert.rejects(
      () => client.readResource({ uri: 'basecoat://skills/components/dialg' }),
      /Did you mean.*dialog/i,
    );
  } finally {
    await client.close();
    await server.close();
  }
});

test('Stage budget helper preserves valid JSON under DEFAULT_STAGE_MAX_BYTES while keeping MAX_DETAIL_BYTES = 1999', () => {
  assert.equal(MAX_DETAIL_BYTES, 1999);
  assert.equal(DEFAULT_STAGE_MAX_BYTES, 24_000);

  const oversized = {
    stage: '3-test',
    items: Array.from({ length: 400 }, (_, i) => ({
      id: `item-${i}`,
      description: 'Basecoat component stack metadata payload '.repeat(3),
    })),
    summary: 'ok',
  };
  const bounded = toMCPJsonText(oversized, DEFAULT_STAGE_MAX_BYTES);
  assert(Buffer.byteLength(bounded, 'utf8') <= DEFAULT_STAGE_MAX_BYTES);
  const parsed = JSON.parse(bounded) as { truncated?: boolean; items: unknown[] };
  assert.equal(parsed.truncated, true);
  assert(Array.isArray(parsed.items) && parsed.items.length > 0 && parsed.items.length < 400);
});

test('owned source files contain zero network imports and zero http(s):// literals', () => {
  const ownedTsFiles = [
    join(root, 'src', 'server', 'index.ts'),
    join(root, 'src', 'server', 'stdio.ts'),
    join(root, 'src', 'server', 'version.ts'),
    join(root, 'src', 'design', 'integration.ts'),
    join(root, 'src', 'design', 'theming.ts'),
    join(root, 'src', 'design', 'rhythm.ts'),
    join(root, 'src', 'tools', 'budget.ts'),
    join(root, 'src', 'tools', 'suggest.ts'),
    join(root, 'src', 'tools', 'tool-input.ts'),
    join(root, 'src', 'tools', 'setup-config.ts'),
    join(root, 'src', 'tools', 'rules-enforcer.ts'),
    join(root, 'src', 'tools', 'creative-director.ts'),
    join(root, 'src', 'tools', 'page-architect.ts'),
    join(root, 'src', 'tools', 'compose-stack.ts'),
    join(root, 'src', 'tools', 'quality-inspector.ts'),
    join(root, 'src', 'tools', 'validate.ts'),
    join(root, 'src', 'semantics', 'fixtures.ts'),
    join(root, 'src', 'semantics', 'tools.ts'),
  ];
  const forbidden: RegExp[] = [
    /\bfetch\s*\(/,
    /from\s+['"](?:node:)?(?:http|https|net|tls|dns|dgram|http2)['"]/,
    /https?:\/\//,
  ];
  for (const file of ownedTsFiles) {
    const content = readFileSync(file, 'utf8');
    for (const pat of forbidden) {
      assert.doesNotMatch(content, pat, `${file} matched forbidden pattern ${pat}`);
    }
  }
  assert(walkTsFiles(join(root, 'src')).length > 0);
});

test('build_page sends a template id as pageId, anything else as intent, and asks for the guidance topics', async () => {
  const server = createServer(root);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'build-page-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const text = async (pageType: string) => {
      const { messages } = await client.getPrompt({ name: 'build_page', arguments: { pageType } });
      return (messages[0]!.content as { text: string }).text;
    };
    const template = await text('admin-dashboard');
    assert.match(template, /basecoat_page_architect \{ pageId: "admin-dashboard" \} for scaffold \+ antiSlopRequirements/);

    const other = await text('auth-split-flow');
    assert.match(other, /basecoat_page_architect \{ intent: "auth-split-flow" \}/);
    // list: true filters by substring, so a non-template intent would list nothing.
    assert.match(other, /\{ list: true \} browses page ids/);
    assert.doesNotMatch(other, /antiSlopRequirements/);

    assert.match(other, /\{ topic: "anti-slop" \}.*\{ topic: "composition" \}/);
    assert.doesNotMatch(other, /trend: true/);
  } finally {
    await client.close();
    await server.close();
  }
});
