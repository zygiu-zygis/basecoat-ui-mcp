#!/usr/bin/env node
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from './index.js';

const USAGE = [
  'Usage:',
  '  basecoat-ui-mcp [--project-root /absolute/host/project]',
  '  basecoat-ui-mcp [--project-root /abs/project] --inspect <file|-> [--style-pack mira] [--compact] [--enforce-fsm]',
  '  basecoat-ui-mcp [--project-root /abs/project] --call <toolName> [\'{"key":"value"}\']',
].join('\n');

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
): Promise<number> {
  const server = createServer(projectRoot);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'basecoat-ui-mcp-cli', version: '1.0.0' });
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

  let projectRootArg: string | undefined;
  let inspectTarget: string | undefined;
  let stylePack: string | undefined;
  let compact = false;
  let enforceFsm = false;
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
      inspectTarget = val;
    } else if (flag === '--style-pack') {
      const val = args[++i];
      if (!val) throw new Error(USAGE);
      stylePack = val;
    } else if (flag === '--compact') {
      compact = true;
    } else if (flag === '--enforce-fsm') {
      enforceFsm = true;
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

  if (inspectTarget && callToolName) {
    throw new Error('Pass either --inspect or --call, not both.');
  }

  const projectRoot = resolve(projectRootArg ?? process.env.BASECOAT_PROJECT_ROOT ?? process.cwd());
  if (!(await stat(projectRoot)).isDirectory()) throw new Error('Project root must be a directory.');

  if (inspectTarget) {
    const source = inspectTarget === '-'
      ? await readStdinUtf8()
      : readFileSync(resolve(inspectTarget), 'utf8');
    const toolArgs: Record<string, unknown> = {
      code: source,
      ...(inspectTarget.toLowerCase().endsWith('.astro') ? { environment: 'astro' } : {}),
      ...(stylePack ? { stylePack } : {}),
      ...(compact ? { densityProfile: 'compact' } : {}),
      ...(enforceFsm ? { enforceFsm: true } : {}),
    };
    process.exitCode = await callOneShot(projectRoot, 'basecoat_quality_inspector', toolArgs);
    return;
  }

  if (callToolName) {
    let parsedArgs: Record<string, unknown> = {};
    if (callArgsRaw !== undefined) {
      const decoded = JSON.parse(callArgsRaw) as unknown;
      if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
        throw new Error('--call arguments must be a JSON object.');
      }
      parsedArgs = decoded as Record<string, unknown>;
    }
    process.exitCode = await callOneShot(projectRoot, callToolName, parsedArgs);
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
