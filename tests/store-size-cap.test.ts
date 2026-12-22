// Author and maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MacroError } from '../src/macros/packets.js';
import { getCompiledRegistry } from '../src/macros/registry.js';
import { openFilesystemDesignStore, publishImmutableJson } from '../src/macros/store.js';

const OVER_CAP = 16 * 1024 * 1024 + 1;
const tooLarge = (error: unknown) => error instanceof MacroError && error.code === 'FILE_TOO_LARGE';

test('the design store refuses to read or publish a JSON file over 16 MiB', async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), 'basecoat-size-cap-'));
  try {
    const store = await openFilesystemDesignStore(projectRoot, { create: true });
    const registry = getCompiledRegistry();
    await store.create({
      designId: 'big',
      profile: registry.aliases['app-default']!,
      operationId: 'op-create',
      registry,
    });
    // Still valid JSON for the same session, so only the size can refuse it.
    const path = join(store.getDesignerRoot(), 'sessions', 'big', 'revisions', '0.json');
    await writeFile(path, (await readFile(path, 'utf8')).padEnd(OVER_CAP, ' '));
    await assert.rejects(() => store.read('big'), tooLarge);

    const target = join(store.getDesignerRoot(), 'sessions', 'big', 'revisions', '1.json');
    await assert.rejects(
      () => publishImmutableJson(store.getDesignerRoot(), target, { pad: 'x'.repeat(OVER_CAP) }),
      tooLarge,
    );
    await assert.rejects(() => readFile(target), { code: 'ENOENT' });
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});
