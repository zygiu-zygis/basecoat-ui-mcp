#!/usr/bin/env node
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { createServer, inferEnvironmentFromPath } from './index.js';
import { SERVER_VERSION } from './version.js';

const USAGE = [
  'Usage:',
  '  basecoat-ui-mcp [--version|-v]',
  '  basecoat-ui-mcp [--project-root /absolute/host/project]',
  '  basecoat-ui-mcp [--project-root /abs/project] --inspect <file|dir|-> [...] [--include-scripts] [--style-pack mira] [--compact] [--enforce-fsm] [--scope main] [--cms]',
  '  basecoat-ui-mcp [--project-root /abs/project] --call <toolName> [\'{"key":"value"}\']',
].join('\n');

const INSPECT_SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git', 'test-fixtures']);

function findRepoMarkerUpwards(startPath: string): string | undefined {
  let base = startPath;
  try {
    base = realpathSync(startPath);
  } catch {
    base = resolve(startPath);
  }
  let dir = existsSync(base) && statSync(base).isDirectory() ? base : dirname(base);
  while (true) {
    if (existsSync(join(dir, '.git')) || existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function findEnclosingRepoRoot(startPath: string): string {
  return findRepoMarkerUpwards(startPath) ?? process.cwd();
}

function collectInspectFiles(targets: readonly string[], includeScripts = false): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!INSPECT_SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name));
      } else if (entry.isFile()) {
        if (/\.(?:astro|html?|phtml|php)$/i.test(entry.name)) {
          files.push(join(dir, entry.name));
        } else if (
          includeScripts &&
          /\.(?:astro|html?|phtml|php|[cm]?[jt]s)$/i.test(entry.name) &&
          !/\.d\.[cm]?ts$/i.test(entry.name) &&
          !/\.(?:test|spec)\.[cm]?[jt]s$/i.test(entry.name)
        ) {
          files.push(join(dir, entry.name));
        }
      }
    }
  };
  for (const target of targets) {
    const abs = realpathSync(resolve(target));
    const st = statSync(abs);
    if (st.isDirectory()) {
      walk(abs);
    } else if (st.isFile()) {
      files.push(abs);
    }
  }
  return files;
}

async function readStdinUtf8(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function callOneShot(
  projectRoot: string,
  toolName: string,
  args: Record<string, unknown>,
  failOnInvalidReport = false,
): Promise<number> {
  const server = createServer(projectRoot);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'basecoat-ui-mcp-cli', version: SERVER_VERSION });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const res = await client.callTool({ name: toolName, arguments: args });
    const text = (res.content as Array<{ type?: string; text?: string }>)
      .map(c => c.text ?? '')
      .filter(Boolean)
      .join('\n');
    if (res.isError) {
      console.error(text || 'Tool call failed.');
      return 1;
    }
    console.log(text);
    if (failOnInvalidReport) {
      try {
        // A batch report counts failures; a single-file report carries `passed`.
        const parsed = JSON.parse(text) as { failedCount?: number; passed?: boolean };
        if (parsed.passed === false || (typeof parsed.failedCount === 'number' && parsed.failedCount > 0)) return 1;
      } catch {
        // Non-JSON output is treated as exited cleanly.
      }
    }
    return 0;
  } finally {
    await client.close();
    await server.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log(SERVER_VERSION);
    return;
  }

  let projectRootArg: string | undefined;
  const inspectTargets: string[] = [];
  let stylePack: string | undefined;
  let compact = false;
  let enforceFsm = false;
  let includeScripts = false;
  let cms = false;
  let scope: 'document' | 'main' | undefined;
  let callToolName: string | undefined;
  let callArgsRaw: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const flag = args[i]!;
    if (flag === '--project-root') {
      const val = args[++i];
      if (!val) throw new Error(USAGE);
      projectRootArg = val;
    } else if (flag === '--inspect') {
      const val = args[++i];
      if (!val) throw new Error(USAGE);
      inspectTargets.push(val);
      while (i + 1 < args.length && !args[i + 1]!.startsWith('--')) {
        inspectTargets.push(args[++i]!);
      }
    } else if (flag === '--style-pack') {
      const val = args[++i];
      if (!val) throw new Error(USAGE);
      stylePack = val;
    } else if (flag === '--compact') {
      compact = true;
    } else if (flag === '--enforce-fsm') {
      enforceFsm = true;
    } else if (flag === '--include-scripts') {
      includeScripts = true;
    } else if (flag === '--cms') {
      cms = true;
    } else if (flag === '--scope') {
      const val = args[++i];
      if (val !== 'document' && val !== 'main') throw new Error(USAGE);
      scope = val;
    } else if (flag === '--call') {
      const name = args[++i];
      if (!name) throw new Error(USAGE);
      callToolName = name;
      if (i + 1 < args.length && !args[i + 1]!.startsWith('--')) {
        callArgsRaw = args[++i];
      }
    } else {
      throw new Error(USAGE);
    }
  }

  if (inspectTargets.length > 0 && callToolName) {
    throw new Error('Pass either --inspect or --call, not both.');
  }

  const inferredInspectRoot =
    !projectRootArg && inspectTargets.length > 0 && inspectTargets[0] !== '-'
      ? findEnclosingRepoRoot(resolve(inspectTargets[0]!))
      : undefined;

  if (callToolName) {
    let parsedArgs: Record<string, unknown> = {};
    if (callArgsRaw !== undefined) {
      const decoded = JSON.parse(callArgsRaw) as unknown;
      if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
        throw new Error('--call arguments must be a JSON object.');
      }
      parsedArgs = decoded as Record<string, unknown>;
    }

    const rawArgProjectRoot =
      typeof parsedArgs.projectRoot === 'string' && parsedArgs.projectRoot.trim().length > 0
        ? parsedArgs.projectRoot.trim()
        : undefined;
    const argProjectRoot = rawArgProjectRoot && isAbsolute(rawArgProjectRoot) ? rawArgProjectRoot : undefined;
    const argFilePathRoot =
      typeof parsedArgs.filePath === 'string' && isAbsolute(parsedArgs.filePath)
        ? findRepoMarkerUpwards(parsedArgs.filePath)
        : undefined;
    const argFilePathsFirst = Array.isArray(parsedArgs.filePaths) ? parsedArgs.filePaths[0] : undefined;
    const argFilePathsRoot =
      typeof argFilePathsFirst === 'string' && isAbsolute(argFilePathsFirst)
        ? findRepoMarkerUpwards(argFilePathsFirst)
        : undefined;
    const claudeProjectDir =
      process.env.CLAUDE_PROJECT_DIR &&
      existsSync(process.env.CLAUDE_PROJECT_DIR) &&
      statSync(process.env.CLAUDE_PROJECT_DIR).isDirectory()
        ? resolve(process.env.CLAUDE_PROJECT_DIR)
        : undefined;

    const callProjectRootRaw = resolve(
      projectRootArg ??
        process.env.BASECOAT_PROJECT_ROOT ??
        argProjectRoot ??
        argFilePathRoot ??
        argFilePathsRoot ??
        findRepoMarkerUpwards(process.cwd()) ??
        claudeProjectDir ??
        process.cwd(),
    );
    if (!(await stat(callProjectRootRaw)).isDirectory()) throw new Error('Project root must be a directory.');
    const callProjectRoot = realpathSync(callProjectRootRaw);
    process.exitCode = await callOneShot(callProjectRoot, callToolName, parsedArgs);
    return;
  }

  const projectRootRaw = resolve(
    projectRootArg ?? process.env.BASECOAT_PROJECT_ROOT ?? inferredInspectRoot ?? process.cwd(),
  );
  if (!(await stat(projectRootRaw)).isDirectory()) throw new Error('Project root must be a directory.');
  const projectRoot = realpathSync(projectRootRaw);

  if (inspectTargets.length > 0) {
    if (inspectTargets.length === 1 && inspectTargets[0] === '-') {
      const source = await readStdinUtf8();
      const toolArgs: Record<string, unknown> = {
        code: source,
        ...(stylePack ? { stylePack } : {}),
        ...(compact ? { densityProfile: 'compact' } : {}),
        ...(enforceFsm ? { enforceFsm: true } : {}),
        ...(scope ? { scope } : {}),
        ...(cms ? { cms: true } : {}),
      };
      process.exitCode = await callOneShot(projectRoot, 'basecoat_quality_inspector', toolArgs, true);
      return;
    }

    const firstAbs = resolve(inspectTargets[0]!);
    if (inspectTargets.length === 1 && existsSync(firstAbs) && statSync(firstAbs).isFile()) {
      const source = readFileSync(firstAbs, 'utf8');
      const inferredEnv = inferEnvironmentFromPath(firstAbs);
      const toolArgs: Record<string, unknown> = {
        code: source,
        ...(inferredEnv ? { environment: inferredEnv } : {}),
        ...(stylePack ? { stylePack } : {}),
        ...(compact ? { densityProfile: 'compact' } : {}),
        ...(enforceFsm ? { enforceFsm: true } : {}),
        ...(scope ? { scope } : {}),
        ...(cms ? { cms: true } : {}),
      };
      process.exitCode = await callOneShot(projectRoot, 'basecoat_quality_inspector', toolArgs, true);
      return;
    }

    const files = collectInspectFiles(inspectTargets, includeScripts);
    if (files.length === 0) {
      throw new Error(
        includeScripts
          ? 'No .astro, .html, .php, or .js/.ts files found to inspect.'
          : 'No .astro, .html, or .php files found to inspect.',
      );
    }
    const allInsideRoot = files.every(f => {
      const rel = relative(projectRoot, f);
      return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel);
    });
    const toolArgs: Record<string, unknown> = {
      ...(allInsideRoot
        ? { filePaths: files.map(f => relative(projectRoot, f)) }
        : {
            files: files.map(f => {
              const rel = relative(projectRoot, f);
              const label = Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel) ? rel : f;
              const inferredEnv = inferEnvironmentFromPath(f);
              return {
                filePath: label,
                code: readFileSync(f, 'utf8'),
                ...(inferredEnv ? { environment: inferredEnv } : {}),
              };
            }),
          }),
      ...(stylePack ? { stylePack } : {}),
      ...(compact ? { densityProfile: 'compact' } : {}),
      ...(enforceFsm ? { enforceFsm: true } : {}),
      ...(scope ? { scope } : {}),
      ...(cms ? { cms: true } : {}),
    };
    process.exitCode = await callOneShot(projectRoot, 'basecoat_quality_inspector', toolArgs, true);
    return;
  }

  const server = createServer(projectRoot);
  const transport = new StdioServerTransport();
  transport.onclose = () => { void server.close(); };
  await server.connect(transport);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => { void server.close().then(() => process.exit(0)); });
  }
}
main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`basecoat-ui-mcp: ${message}`);
  process.exitCode = 1;
});
