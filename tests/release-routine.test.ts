import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildReleaseEvidence } from '../scripts/release-check.js';
import { SERVER_VERSION } from '../src/server/version.js';

async function makeReleaseFixture(): Promise<string> {
  const fixture = await mkdtemp(join(tmpdir(), 'basecoat-release-'));
  await cp('package.json', join(fixture, 'package.json'));
  await cp('package-lock.json', join(fixture, 'package-lock.json'));
  await cp('server.json', join(fixture, 'server.json'));
  await cp('.claude-plugin', join(fixture, '.claude-plugin'), { recursive: true });
  await cp('.cursor-plugin', join(fixture, '.cursor-plugin'), { recursive: true });
  await mkdir(join(fixture, '.claude', 'rules'), { recursive: true });
  await cp('.claude/rules/basecoat.md', join(fixture, '.claude', 'rules', 'basecoat.md'));
  await mkdir(join(fixture, 'templates', 'cursor'), { recursive: true });
  await cp('templates/cursor/basecoat-designer.mdc', join(fixture, 'templates', 'cursor', 'basecoat-designer.mdc'));
  await cp('skills', join(fixture, 'skills'), { recursive: true });
  await cp('README.md', join(fixture, 'README.md'));
  await cp('src/server', join(fixture, 'src/server'), { recursive: true });
  return fixture;
}

async function updateJsonFixture(
  fixture: string,
  relPath: string,
  update: (data: Record<string, unknown>) => void,
): Promise<void> {
  const path = join(fixture, relPath);
  const parsed = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
  update(parsed);
  await writeFile(path, `${JSON.stringify(parsed, null, 2)}\n`);
}

test('release evidence enforces local parity without probing external surfaces', async () => {
  const evidence = await buildReleaseEvidence('pre-release');

  assert.equal(evidence.parity, 'pass');
  assert.equal(evidence.phase, 'pre-release');
  assert.equal(evidence.package.version, SERVER_VERSION);
  assert(evidence.records.some(record =>
    record.surface === 'server.json version' && record.status === 'match'));
  assert(evidence.records.some(record =>
    record.surface === '.claude-plugin/plugin.json version' && record.status === 'match'));
  assert(evidence.records.some(record =>
    record.surface === '.cursor-plugin/plugin.json version' && record.status === 'match'));
  assert(evidence.records.some(record =>
    record.surface === 'plugin manifest assets existence' && record.status === 'match'));
  assert(evidence.records.some(record =>
    record.surface === 'plugin manifest package files inclusion' && record.status === 'match'));
  const capabilitiesRecord = evidence.records.find(record => record.surface === 'MCP capabilities');
  assert.equal(capabilitiesRecord?.status, 'match');
  assert.equal(capabilitiesRecord?.claims.capabilities.length, 22);
  assert(evidence.records.some(record =>
    record.surface === 'npm package page' && record.status === 'inaccessible'));
  const packageContract = evidence.records.find(record =>
    record.surface === 'package install contract');
  assert.equal(packageContract?.claims.transport, 'stdio');
  assert.equal(packageContract?.expectedIdentity.packageName, '@intellmedia/basecoat-ui-mcp');
  assert.equal(packageContract?.approvalState, 'not-required');
  assert.match(packageContract?.checkedAt ?? '', /^\d{4}-\d{2}-\d{2}T/);
  assert(packageContract?.evidence.length);
  assert.equal(packageContract?.nextAction, 'No action required.');
  const npmSurface = evidence.records.find(record =>
    record.surface === 'npm package page');
  assert.equal(npmSurface?.platform, 'npm package page');
  assert.equal(npmSurface?.approvalState, 'required');
  assert.equal(npmSurface?.expectedIdentity.version, SERVER_VERSION);
  assert(npmSurface?.nextAction.includes('Manually verify'));
  assert(evidence.excludedSurfaces.some(surface =>
    surface.status === 'unrelated search noise'));
  assert.deepEqual(Object.keys(evidence.records[0] ?? {}).sort(), [
    'approvalState',
    'authority',
    'checkedAt',
    'claims',
    'correction',
    'current',
    'evidence',
    'expected',
    'expectedIdentity',
    'nextAction',
    'observedIdentity',
    'owner',
    'platform',
    'status',
    'surface',
    'url',
    'verification',
  ]);
});

test('release evidence supports the post-release parity phase', async () => {
  const evidence = await buildReleaseEvidence('post-release');
  assert.equal(evidence.phase, 'post-release');
  assert.equal(evidence.parity, 'pass');
  assert(evidence.approvalsRequired.includes('npm publish'));
});

test('release evidence fails when authoritative lockfile identity drifts', async (t) => {
  const cases = [
    ['top-level name', (lockfile: Record<string, unknown>) => { lockfile.name = 'wrong-name'; }],
    ['top-level version', (lockfile: Record<string, unknown>) => { lockfile.version = '0.0.0'; }],
    ['root package name', (lockfile: Record<string, unknown>) => {
      (lockfile.packages as Record<string, Record<string, unknown>>)['']!.name = 'wrong-name';
    }],
    ['root package version', (lockfile: Record<string, unknown>) => {
      (lockfile.packages as Record<string, Record<string, unknown>>)['']!.version = '0.0.0';
    }],
  ] as const;

  for (const [label, update] of cases) {
    await t.test(label, async () => {
      const fixture = await makeReleaseFixture();
      try {
        await updateJsonFixture(fixture, 'package-lock.json', update);
        const evidence = await buildReleaseEvidence('pre-release', fixture);
        assert.equal(evidence.parity, 'fail');
        assert(evidence.records.some(record =>
          record.surface.startsWith('package-lock') && record.status === 'stale'));
      } finally {
        await rm(fixture, { recursive: true, force: true });
      }
    });
  }
});

test('release evidence fails when plugin manifest versions or rule/skill references drift', async (t) => {
  await t.test('stale claude plugin version', async () => {
    const fixture = await makeReleaseFixture();
    try {
      await updateJsonFixture(fixture, '.claude-plugin/plugin.json', (manifest) => {
        manifest.version = '0.0.0';
      });
      const evidence = await buildReleaseEvidence('pre-release', fixture);
      assert.equal(evidence.parity, 'fail');
      assert(evidence.records.some(record =>
        record.surface === '.claude-plugin/plugin.json version' && record.status === 'stale'));
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  });

  await t.test('missing plugin rule asset', async () => {
    const fixture = await makeReleaseFixture();
    try {
      await updateJsonFixture(fixture, '.cursor-plugin/plugin.json', (manifest) => {
        manifest.rules = ['.cursor/rules/does-not-exist.mdc'];
      });
      const evidence = await buildReleaseEvidence('pre-release', fixture);
      assert.equal(evidence.parity, 'fail');
      assert(evidence.records.some(record =>
        record.surface === 'plugin manifest assets existence' && record.status === 'missing'));
      assert(evidence.records.some(record =>
        record.surface === 'plugin manifest package files inclusion' && record.status === 'stale'));
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  });
});
