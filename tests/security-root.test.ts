import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server/index.js';

test('a projectRoot outside the host root gets one error whether it exists or not', async () => {
  const base = mkdtempSync(join(tmpdir(), 'basecoat-root-'));
  mkdirSync(join(base, 'host'));
  mkdirSync(join(base, 'outside'));
  const server = createServer(join(base, 'host'));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'security-root-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const replies: string[] = [];
    for (const name of ['outside', 'missing']) {
      const res = await client.callTool({
        name: 'validate_composition',
        arguments: { filePath: 'a.html', projectRoot: join(base, name) },
      });
      assert.equal(res.isError, true, name);
      replies.push((res.content as Array<{ text: string }>)[0]!.text);
    }
    assert.match(replies[0]!, /within host root/);
    assert.equal(replies[0], replies[1]);
  } finally {
    await client.close();
    await server.close();
    rmSync(base, { recursive: true, force: true });
  }
});
