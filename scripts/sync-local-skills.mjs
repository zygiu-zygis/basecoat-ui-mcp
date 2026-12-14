#!/usr/bin/env node

/**
 * Deterministic mirror and drift check for the 3-pillar Basecoat Skill Vault:
 *   skills/basecoat, skills/basecoat-dashboard, skills/basecoat-charts
 *
 * Usage:
 *   node scripts/sync-local-skills.mjs         # mirror to ~/.gemini/config/skills, ~/.claude/skills, ~/.cursor/skills
 *   node scripts/sync-local-skills.mjs --check # verify zero drift (read-only)
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_ROOT = join(ROOT_DIR, 'skills');
const PILLARS = ['basecoat', 'basecoat-dashboard', 'basecoat-charts'];
const HOME = process.env.HOME || homedir();
const TARGET_ROOTS = [
  join(HOME, '.gemini', 'config', 'skills'),
  join(HOME, '.claude', 'skills'),
  join(HOME, '.cursor', 'skills'),
];

const checkOnly = process.argv.includes('--check');

function collectFiles(baseDir) {
  const entries = new Map();
  if (!existsSync(baseDir)) return entries;

  function walk(dir) {
    const items = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      const full = join(dir, item.name);
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        throw new Error(`Unexpected symlink inside skills directory: ${full}`);
      }
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile()) {
        const rel = relative(baseDir, full);
        const sha = createHash('sha256').update(readFileSync(full)).digest('hex');
        entries.set(rel, { full, sha });
      }
    }
  }

  walk(baseDir);
  return entries;
}

function mirrorDirectory(srcDir, dstDir, srcFiles) {
  mkdirSync(dstDir, { recursive: true, mode: 0o755 });
  chmodSync(dstDir, 0o755);

  const existingFiles = collectFiles(dstDir);
  for (const [rel] of existingFiles.entries()) {
    if (!srcFiles.has(rel)) {
      rmSync(join(dstDir, rel), { force: true });
    }
  }

  for (const [rel, meta] of srcFiles.entries()) {
    const targetFile = join(dstDir, rel);
    mkdirSync(dirname(targetFile), { recursive: true, mode: 0o755 });
    chmodSync(dirname(targetFile), 0o755);
    const existing = existingFiles.get(rel);
    if (!existing || existing.sha !== meta.sha) {
      copyFileSync(meta.full, targetFile);
    }
    chmodSync(targetFile, 0o644);
  }
}

let failures = 0;

for (const pillar of PILLARS) {
  const srcDir = join(SKILLS_ROOT, pillar);
  if (!existsSync(srcDir)) {
    console.error(`sync-local-skills: FAIL: missing source pillar ${srcDir}`);
    failures++;
    continue;
  }
  const srcFiles = collectFiles(srcDir);

  for (const targetRoot of TARGET_ROOTS) {
    const dstDir = join(targetRoot, pillar);
    const hasEntry = existsSync(dstDir);
    if (hasEntry && lstatSync(dstDir).isSymbolicLink()) {
      console.log(`sync-local-skills: skip symlink ${dstDir}`);
      continue;
    }

    if (checkOnly) {
      if (!hasEntry) {
        console.error(`sync-local-skills: DRIFT: missing ${dstDir}`);
        failures++;
        continue;
      }
      const dstFiles = collectFiles(dstDir);
      if (dstFiles.size !== srcFiles.size) {
        console.error(`sync-local-skills: DRIFT: ${dstDir} has ${dstFiles.size} files, expected ${srcFiles.size}`);
        failures++;
        continue;
      }
      let mismatch = false;
      for (const [rel, meta] of srcFiles.entries()) {
        const dstMeta = dstFiles.get(rel);
        if (!dstMeta || dstMeta.sha !== meta.sha) {
          console.error(`sync-local-skills: DRIFT: ${dstDir}/${rel} differs from repo`);
          mismatch = true;
          break;
        }
      }
      if (mismatch) {
        failures++;
      } else {
        console.log(`sync-local-skills: ok: ${dstDir} (${dstFiles.size} files)`);
      }
    } else {
      mkdirSync(targetRoot, { recursive: true, mode: 0o755 });
      mirrorDirectory(srcDir, dstDir, srcFiles);
      console.log(`sync-local-skills: synced ${dstDir} (${srcFiles.size} files)`);
    }
  }
}

if (failures > 0) {
  process.exit(1);
}
