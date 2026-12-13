import { existsSync, statSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type ReleaseStatus =
  | 'match'
  | 'stale'
  | 'missing'
  | 'manual correction needed'
  | 'inaccessible'
  | 'unrelated search noise';

export type ReleasePhase = 'pre-release' | 'post-release';

export interface ReleaseRecord {
  surface: string;
  platform: string;
  url: string;
  owner: string;
  authority: string;
  current: string;
  expected: string;
  correction: string;
  status: ReleaseStatus;
  observedIdentity: {
    packageName?: string;
    version?: string;
    mcpName?: string;
  };
  expectedIdentity: {
    packageName?: string;
    version?: string;
    mcpName?: string;
  };
  claims: {
    capabilities: string[];
    install: string;
    transport: string;
  };
  approvalState: 'not-required' | 'required';
  checkedAt: string;
  evidence: string[];
  nextAction: string;
  verification: string;
}

export interface ReleaseEvidence {
  generatedAt: string;
  phase: ReleasePhase;
  package: { name: string; version: string; mcpName: string };
  parity: 'pass' | 'fail';
  records: ReleaseRecord[];
  excludedSurfaces: Array<{ value: string; reason: string; status: 'unrelated search noise' }>;
  approvalsRequired: string[];
}

interface PackageManifest {
  name: string;
  version: string;
  description: string;
  homepage?: string;
  repository?: { url?: string };
  mcpName?: string;
  exports?: Record<string, string>;
  bin?: Record<string, string>;
  files?: string[];
  keywords?: string[];
  scripts?: Record<string, string>;
}

interface LockfileManifest {
  name: string;
  version: string;
  packages?: Record<string, {
    name?: string;
    version?: string;
  }>;
}

interface ServerManifest {
  name: string;
  version: string;
  description?: string;
  websiteUrl?: string;
  packages?: Array<{
    identifier: string;
    version: string;
    transport?: { type?: string };
  }>;
}

interface PluginManifest {
  name?: string;
  version?: string;
  rules?: string[];
  skills?: string[];
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const requiredKeywords = ['mcp', 'mcp-server', 'basecoat-ui', 'shadcn-ui', 'ai-agents'];
const requiredCapabilities = [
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

function isCoveredByPackageFiles(relPath: string, packageFiles: string[]): boolean {
  const normalized = relPath.replace(/^\.\//, '');
  return packageFiles.some((entry) => {
    const cleanEntry = entry.replace(/^\.\//, '').replace(/\/+$/, '');
    return normalized === cleanEntry || normalized.startsWith(`${cleanEntry}/`);
  });
}

function record(
  surface: string,
  authority: string,
  current: string,
  expected: string,
  correction: string,
  status: ReleaseStatus,
  verification: string,
  details: Partial<Pick<
    ReleaseRecord,
    | 'platform'
    | 'url'
    | 'owner'
    | 'observedIdentity'
    | 'expectedIdentity'
    | 'claims'
    | 'approvalState'
    | 'evidence'
    | 'nextAction'
  >> = {},
  checkedAt = new Date().toISOString(),
): ReleaseRecord {
  return {
    surface,
    platform: details.platform ?? 'local repository',
    url: details.url ?? '',
    owner: details.owner ?? 'repository maintainer',
    authority,
    current,
    expected,
    correction,
    status,
    observedIdentity: details.observedIdentity ?? {},
    expectedIdentity: details.expectedIdentity ?? {},
    claims: details.claims ?? {
      capabilities: [],
      install: '',
      transport: '',
    },
    approvalState: details.approvalState ?? 'not-required',
    checkedAt,
    evidence: details.evidence ?? [verification],
    nextAction: details.nextAction ?? (status === 'match'
      ? 'No action required.'
      : correction),
    verification,
  };
}

function parityRecord(
  surface: string,
  authority: string,
  current: string,
  expected: string,
  verification: string,
): ReleaseRecord {
  const matches = current === expected;
  return record(
    surface,
    authority,
    current,
    expected,
    matches ? 'No correction required.' : 'Correct the local authoritative metadata before publication.',
    matches ? 'match' : 'stale',
    verification,
    {
      observedIdentity: { version: current },
      expectedIdentity: { version: expected },
      evidence: [verification, `${current} compared with ${expected}`],
    },
  );
}

export async function buildReleaseEvidence(
  phase: ReleasePhase = 'pre-release',
  repositoryRoot = root,
): Promise<ReleaseEvidence> {
  const [
    packageText,
    lockfileText,
    serverText,
    claudePluginText,
    cursorPluginText,
    readme,
  ] = await Promise.all([
    readFile(resolve(repositoryRoot, 'package.json'), 'utf8'),
    readFile(resolve(repositoryRoot, 'package-lock.json'), 'utf8'),
    readFile(resolve(repositoryRoot, 'server.json'), 'utf8'),
    readFile(resolve(repositoryRoot, '.claude-plugin/plugin.json'), 'utf8'),
    readFile(resolve(repositoryRoot, '.cursor-plugin/plugin.json'), 'utf8'),
    readFile(resolve(repositoryRoot, 'README.md'), 'utf8'),
  ]);
  const packageJson = JSON.parse(packageText) as PackageManifest;
  const lockfileJson = JSON.parse(lockfileText) as LockfileManifest;
  const serverJson = JSON.parse(serverText) as ServerManifest;
  const claudePluginJson = JSON.parse(claudePluginText) as PluginManifest;
  const cursorPluginJson = JSON.parse(cursorPluginText) as PluginManifest;
  const serverPackage = serverJson.packages?.[0];
  const packageName = packageJson.name;
  const version = packageJson.version;
  const mcpName = packageJson.mcpName ?? '';
  const checkedAt = new Date().toISOString();
  const packageFiles = packageJson.files ?? [];
  const serverDescriptionLen = serverJson.description?.length ?? 0;

  const records: ReleaseRecord[] = [
    parityRecord('server.json version', 'package.json.version', serverJson.version, version, 'JSON parity check'),
    parityRecord(
      'server.json package version',
      'package.json.version',
      serverPackage?.version ?? '(missing)',
      version,
      'JSON parity check',
    ),
    parityRecord(
      'server.json package identifier',
      'package.json.name',
      serverPackage?.identifier ?? '(missing)',
      packageName,
      'JSON/package identity check',
    ),
    parityRecord(
      'server.json MCP name',
      'package.json.mcpName',
      serverJson.name,
      mcpName,
      'JSON/package identity check',
    ),
    parityRecord(
      'server.json transport',
      'server implementation and server.json',
      serverPackage?.transport?.type ?? '(missing)',
      'stdio',
      'Manifest transport check',
    ),
    record(
      'server.json description length',
      'MCP Registry 100-character limit',
      `${serverDescriptionLen} chars`,
      '1..100 chars',
      serverDescriptionLen > 0 && serverDescriptionLen <= 100
        ? 'No correction required.'
        : 'Shorten server.json description to 100 characters or fewer.',
      serverDescriptionLen > 0 && serverDescriptionLen <= 100 ? 'match' : 'stale',
      'server.json description length check',
      {
        evidence: [`server.json description length=${serverDescriptionLen}`],
      },
      checkedAt,
    ),
    parityRecord(
      '.claude-plugin/plugin.json version',
      'package.json.version',
      claudePluginJson.version ?? '(missing)',
      version,
      'Plugin manifest version parity check',
    ),
    parityRecord(
      '.cursor-plugin/plugin.json version',
      'package.json.version',
      cursorPluginJson.version ?? '(missing)',
      version,
      'Plugin manifest version parity check',
    ),
  ];

  const pluginAssetEntries = [
    ...(claudePluginJson.rules ?? []).map(path => ({ manifest: '.claude-plugin/plugin.json', path })),
    ...(claudePluginJson.skills ?? []).map(path => ({ manifest: '.claude-plugin/plugin.json', path })),
    ...(cursorPluginJson.rules ?? []).map(path => ({ manifest: '.cursor-plugin/plugin.json', path })),
    ...(cursorPluginJson.skills ?? []).map(path => ({ manifest: '.cursor-plugin/plugin.json', path })),
  ];
  const missingPluginAssets = pluginAssetEntries.filter(
    ({ path }) => !existsSync(resolve(repositoryRoot, path)),
  );
  const unpackagedPluginAssets = pluginAssetEntries.filter(
    ({ path }) => !isCoveredByPackageFiles(path, packageFiles),
  );

  records.push(
    record(
      'plugin manifest assets existence',
      '.claude-plugin/plugin.json and .cursor-plugin/plugin.json',
      missingPluginAssets.length === 0
        ? `${pluginAssetEntries.length} referenced rule/skill paths present`
        : `missing: ${missingPluginAssets.map(entry => `${entry.manifest}:${entry.path}`).join(', ')}`,
      'all plugin rule and skill paths exist on disk',
      missingPluginAssets.length === 0
        ? 'No correction required.'
        : 'Fix or restore missing rule/skill files referenced by plugin manifests.',
      missingPluginAssets.length === 0 ? 'match' : 'missing',
      'filesystem existence check for plugin rules and skills',
      {
        platform: 'plugin manifests',
        evidence: pluginAssetEntries.map(entry => `${entry.manifest} -> ${entry.path}`),
      },
      checkedAt,
    ),
    record(
      'plugin manifest package files inclusion',
      'package.json.files',
      unpackagedPluginAssets.length === 0
        ? `all ${pluginAssetEntries.length} plugin rule/skill paths covered by package.json files`
        : `excluded: ${unpackagedPluginAssets.map(entry => `${entry.manifest}:${entry.path}`).join(', ')}`,
      'all plugin rule and skill paths included in package.json files allowlist',
      unpackagedPluginAssets.length === 0
        ? 'No correction required.'
        : 'Add missing rule or skill paths to package.json files allowlist.',
      unpackagedPluginAssets.length === 0 ? 'match' : 'stale',
      'package.json files allowlist coverage check',
      {
        platform: 'npm package metadata',
        evidence: packageFiles,
      },
      checkedAt,
    ),
  );

  const lockfileRoot = lockfileJson.packages?.[''];
  records.push(
    parityRecord(
      'package-lock metadata name',
      'package.json.name',
      lockfileJson.name ?? '(missing)',
      packageName,
      'package-lock metadata parity check',
    ),
    parityRecord(
      'package-lock metadata version',
      'package.json.version',
      lockfileJson.version ?? '(missing)',
      version,
      'package-lock metadata parity check',
    ),
    parityRecord(
      'package-lock root package name',
      'package.json.name',
      lockfileRoot?.name ?? '(missing)',
      packageName,
      'package-lock root package parity check',
    ),
    parityRecord(
      'package-lock root package version',
      'package.json.version',
      lockfileRoot?.version ?? '(missing)',
      version,
      'package-lock root package parity check',
    ),
  );

  const bin = packageJson.bin?.['basecoat-ui-mcp'];
  const stdioPath = resolve(repositoryRoot, 'dist/server/stdio.js');
  const stdioExists = existsSync(stdioPath);
  const stdioExecutable = stdioExists ? (statSync(stdioPath).mode & 0o111) !== 0 : true;
  const exportsValid =
    packageJson.exports?.['.'] === './dist/server/index.js' &&
    packageJson.exports?.['./package.json'] === './package.json';
  const filesValid =
    packageFiles.includes('dist') &&
    packageFiles.includes('server.json') &&
    packageFiles.includes('.claude/rules/basecoat.md') &&
    packageFiles.includes('.claude-plugin') &&
    packageFiles.includes('.cursor-plugin');
  const installContractOk = bin === 'dist/server/stdio.js' && exportsValid && filesValid && stdioExecutable;

  records.push(record(
    'package install contract',
    'package.json',
    `${bin ?? '(missing)'}; stdioExec=${stdioExists ? String(stdioExecutable) : 'unbuilt'}; exports=${JSON.stringify(packageJson.exports ?? {})}; files=${packageFiles.join(', ') || '(missing)'}`,
    'bin points to dist/server/stdio.js (0o755 when built), exports defines "." and "./package.json", and files allowlist includes runtime/plugins/rules/server.json',
    installContractOk
      ? 'No correction required.'
      : 'Correct package.json bin/exports/files or rebuild dist/server/stdio.js with 0o755 before publication.',
    installContractOk ? 'match' : 'stale',
    'package.json contract check',
    {
      platform: 'npm package metadata',
      url: `https://www.npmjs.com/package/${packageName}`,
      observedIdentity: { packageName, version, mcpName },
      expectedIdentity: { packageName, version, mcpName },
      claims: {
        capabilities: requiredCapabilities,
        install: 'bin basecoat-ui-mcp -> dist/server/stdio.js; dist, rules, plugins, and server.json packaged',
        transport: 'stdio',
      },
      evidence: ['package.json bin, exports, and files allowlist'],
    },
    checkedAt,
  ));

  const scripts = Object.keys(packageJson.scripts ?? {}).sort();
  records.push(record(
    'local verification scripts',
    'package.json.scripts',
    scripts.join(', '),
    'check, test, and pack verification are available',
    scripts.includes('check') && scripts.includes('test')
      ? 'No correction required.'
      : 'Add or repair the local verification scripts.',
    scripts.includes('check') && scripts.includes('test') ? 'match' : 'missing',
    'script inventory check',
    {
      platform: 'local repository',
      evidence: ['package.json scripts'],
      nextAction: 'Run the focused local verification commands.',
    },
    checkedAt,
  ));

  const capabilityText = await readFile(resolve(repositoryRoot, 'src/server/index.ts'), 'utf8');
  const missingCapabilities = requiredCapabilities.filter(capability => !capabilityText.includes(`'${capability}'`));
  records.push(record(
    'MCP capabilities',
    'src/server/index.ts and package contract tests',
    missingCapabilities.length === 0 ? requiredCapabilities.join(', ') : `missing: ${missingCapabilities.join(', ')}`,
    requiredCapabilities.join(', '),
    missingCapabilities.length === 0 ? 'No correction required.' : 'Restore missing local capability registration/tests.',
    missingCapabilities.length === 0 ? 'match' : 'missing',
    'static registration check; runtime exercise remains npm run test',
    {
      platform: 'MCP server source',
      observedIdentity: { packageName, version, mcpName },
      expectedIdentity: { packageName, version, mcpName },
      claims: {
        capabilities: requiredCapabilities,
        install: 'compiled package entry is tested separately',
        transport: 'stdio',
      },
      evidence: ['src/server/index.ts capability registration (22 canonical tools)'],
      nextAction: missingCapabilities.length === 0
        ? 'Exercise capabilities with the focused runtime test.'
        : 'Restore missing capability registration and tests.',
    },
    checkedAt,
  ));

  const missingKeywords = requiredKeywords.filter(keyword => !(packageJson.keywords ?? []).includes(keyword));
  const stuffing = (packageJson.keywords ?? []).filter((keyword, index, keywords) => keywords.indexOf(keyword) !== index);
  const seoCurrent = `keywords=${packageJson.keywords?.join(', ') ?? '(missing)'}; README bytes=${Buffer.byteLength(readme, 'utf8')}`;
  records.push(record(
    'SEO/discoverability copy',
    'package.json keywords and README.md',
    seoCurrent,
    `useful MCP/Basecoat/shadcn/agent terms; no duplicates or misleading claims; required=${requiredKeywords.join(', ')}`,
    missingKeywords.length === 0 && stuffing.length === 0
      ? 'No correction required; review copy for clarity, not keyword stuffing.'
      : 'Improve useful terms and remove duplicates; do not add repetitive keywords.',
    missingKeywords.length === 0 && stuffing.length === 0 ? 'match' : 'manual correction needed',
    'keyword presence/duplicate check; human copy review required',
    {
      platform: 'npm and GitHub documentation',
      url: packageJson.homepage ?? '',
      observedIdentity: { packageName, version, mcpName },
      expectedIdentity: { packageName, version, mcpName },
      evidence: ['package.json keywords and README.md'],
      nextAction: missingKeywords.length === 0 && stuffing.length === 0
        ? 'Review wording manually before publication.'
        : 'Correct missing or duplicate discoverability terms.',
    },
    checkedAt,
  ));

  const externalSurfaces = [
    ['GitHub repository', packageJson.repository?.url ?? packageJson.homepage ?? '(missing)', packageJson.homepage ?? '(missing)'],
    ['npm package page', `https://www.npmjs.com/package/${packageName}`, `published ${packageName}@${version}`],
    ['official MCP Registry', `https://registry.modelcontextprotocol.io/?q=${encodeURIComponent(mcpName)}`, `${mcpName} -> ${packageName}@${version}`],
  ] as const;
  for (const [surface, current, expected] of externalSurfaces) {
    records.push(record(
      surface,
      'external public surface',
      current,
      expected,
      'Requires explicit approval and a maintainer-controlled platform action.',
      'inaccessible',
      'Not probed: this routine performs no network requests or external writes.',
      {
        platform: surface,
        url: current.startsWith('http') ? current : '',
        owner: 'maintainer-controlled external platform',
        observedIdentity: {},
        expectedIdentity: { packageName, version, mcpName },
        claims: {
          capabilities: requiredCapabilities,
          install: `published ${packageName}@${version}`,
          transport: 'stdio',
        },
        approvalState: 'required',
        evidence: ['Local-only routine intentionally does not probe external surfaces.'],
        nextAction: `Manually verify ${surface} after the approved publication action.`,
      },
      checkedAt,
    ));
  }

  const localParityFailed = records.some(item => ['stale', 'missing'].includes(item.status));
  return {
    generatedAt: new Date().toISOString(),
    phase,
    package: { name: packageName, version, mcpName },
    parity: localParityFailed ? 'fail' : 'pass',
    records,
    excludedSurfaces: [
      {
        value: 'README badges, download counts, upstream Basecoat/shadcn references, and search-result snippets',
        reason: 'Presentation/reference or search noise; not authoritative release identity.',
        status: 'unrelated search noise',
      },
    ],
    approvalsRequired: [
      'git push, immutable tag, or GitHub release',
      'npm publish',
      'MCP Registry publication',
      'manual directory/catalog corrections',
    ],
  };
}

async function main(): Promise<void> {
  const phaseArg = process.argv.find(argument => argument.startsWith('--phase='))?.slice('--phase='.length);
  const output = process.argv.find(argument => argument.startsWith('--write='))?.slice('--write='.length);
  if (phaseArg !== undefined && phaseArg !== 'pre-release' && phaseArg !== 'post-release') {
    throw new Error('--phase must be pre-release or post-release');
  }
  const evidence = await buildReleaseEvidence(phaseArg as ReleasePhase | undefined);
  const json = `${JSON.stringify(evidence, null, 2)}\n`;
  if (output) {
    const destination = resolve(root, output);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, json, 'utf8');
  }
  process.stdout.write(json);
  if (evidence.parity === 'fail') process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
