// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { discoverProjectCssClasses, discoverProjectStringConsts } from '../src/tools/validate.js';

/** A project root next to an "outside" directory holding one CSS, Astro and TS file. */
function withProject(run: (root: string, outside: string) => void) {
  const temp = mkdtempSync(join(tmpdir(), 'basecoat-containment-'));
  try {
    const root = join(temp, 'project');
    const outside = join(temp, 'outside');
    mkdirSync(root);
    mkdirSync(outside);
    writeFileSync(join(outside, 'leak.css'), '.outside-css { color: red; }\n');
    writeFileSync(join(outside, 'leak.astro'), '<style>.outside-astro { color: red; }</style>\n');
    writeFileSync(join(outside, 'leak.ts'), "export const OUTSIDE_CLASSES = 'outside-const';\n");
    run(root, outside);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function assertNothingOutside(root: string) {
  const classes = discoverProjectCssClasses(root);
  assert.deepEqual([...classes].filter(name => name.startsWith('outside-')), []);
  assert.equal(discoverProjectStringConsts(root).has('OUTSIDE_CLASSES'), false);
}

describe('project discovery containment', () => {
  it('does not follow start directories that link outside the project root', () => {
    withProject((root, outside) => {
      mkdirSync(join(root, 'src'));
      for (const dir of ['src/lib', 'src/styles', 'src/pages', 'theme']) symlinkSync(outside, join(root, dir));
      assertNothingOutside(root);
    });
  });

  it('does not follow a linked src directory', () => {
    withProject((root, outside) => {
      mkdirSync(join(outside, 'lib'));
      writeFileSync(join(outside, 'lib/deep.ts'), "export const OUTSIDE_CLASSES = 'outside-deep';\n");
      symlinkSync(outside, join(root, 'src'));
      assertNothingOutside(root);
    });
  });

  it('follows a directory link that stays inside the project root', () => {
    withProject(root => {
      mkdirSync(join(root, 'shared'));
      mkdirSync(join(root, 'src'));
      writeFileSync(join(root, 'shared/ui.ts'), "export const INSIDE_CLASSES = 'inside-const';\n");
      symlinkSync(join(root, 'shared'), join(root, 'src/lib'));
      assert.equal(discoverProjectStringConsts(root).get('INSIDE_CLASSES'), 'inside-const');
    });
  });
});
