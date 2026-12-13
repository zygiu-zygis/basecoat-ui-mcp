import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT_DIR, 'src');

function walkTsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walkTsFiles(full));
    } else if (full.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files.sort();
}

const FORBIDDEN_PATTERNS: Array<[string, RegExp]> = [
  ['global fetch call', /\bfetch\s*\(/],
  ['node:http import', /from\s+["']node:http["']/],
  ['node:https import', /from\s+["']node:https["']/],
  ['node:net import', /from\s+["']node:net["']/],
  ['node:tls import', /from\s+["']node:tls["']/],
  ['node:dns import', /from\s+["']node:dns["']/],
  ['node:dgram import', /from\s+["']node:dgram["']/],
  ['node:http2 import', /from\s+["']node:http2["']/],
  ['bare network module import', /from\s+["'](?:http|https|net|tls|dns|dgram|http2)["']/],
  ['third-party network client import', /from\s+["'](?:ws|undici|node-fetch|axios|got|ky)["']/],
  [
    'dynamic network module import',
    /import\s*\(\s*["'](?:node:)?(?:http|https|net|tls|dns|dgram|http2|ws|undici|node-fetch|axios|got|ky)["']/,
  ],
  ['WebSocket instantiation', /\bnew\s+WebSocket\b/],
  ['EventSource instantiation', /\bnew\s+EventSource\b/],
  ['XMLHttpRequest instantiation', /\bnew\s+XMLHttpRequest\b/],
  ['http/https request call', /\bhttps?\.(?:request|get)\s*\(/],
  ['net connect call', /\bnet\.(?:connect|createConnection)\s*\(/],
];

test('network isolation: src/**/*.ts contains no forbidden network imports or calls', () => {
  const files = walkTsFiles(SRC_DIR);
  assert(files.length > 0, 'expected TypeScript files under src/');

  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const rel = relative(ROOT_DIR, file);
    for (const [label, pattern] of FORBIDDEN_PATTERNS) {
      assert.equal(
        pattern.test(content),
        false,
        `${rel} matches forbidden ${label} pattern`,
      );
    }
  }
});
