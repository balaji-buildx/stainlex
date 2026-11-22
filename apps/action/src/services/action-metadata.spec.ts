import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hostedStainlessApiKeyInput } from '@stainlex/repo';
import { afterEach, describe, expect, it } from 'vitest';

import { commentOutputDirectoryDescription } from '../constants/comment-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionInputService } from './action-input.service.js';

const generator = fileURLToPath(
  new URL('../../tools/generate-action-metadata.mjs', import.meta.url),
);
const hostedNameGuard = fileURLToPath(
  new URL('../../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

function runNode(script: string, ...args: string[]): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

describe('generate-action-metadata', () => {
  const temporaryRoots: string[] = [];

  afterEach(() => {
    temporaryRoots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
  });

  /** Generates into `<root>/apps/action/dist`, the layout the guard walks. */
  function generate(): { root: string; distDirectory: string } {
    const root = mkdtempSync(join(tmpdir(), 'stainlex-action-metadata-'));
    temporaryRoots.push(root);
    const distDirectory = join(root, 'apps', 'action', 'dist');
    expect(runNode(generator, '--out', distDirectory).status).toBe(0);
    return { root, distDirectory };
  }

  it('regenerates byte-identical metadata, and --check catches an edit', () => {
    const { distDirectory } = generate();

    expect(runNode(generator, '--out', distDirectory, '--check').status).toBe(0);

    appendFileSync(join(distDirectory, 'action.yml'), '# edited\n');
    const stale = runNode(generator, '--out', distDirectory, '--check');
    expect(stale.status).toBe(1);
    expect(stale.stdout).toContain('action.yml: differs from the generated metadata');
  });

  it('declares the hosted-service inputs, and the guard passes because it skips dist/', () => {
    const { root, distDirectory } = generate();

    expect(readFileSync(join(distDirectory, 'action.yml'), 'utf8')).toContain(
      `  ${hostedStainlessApiKeyInput}:\n`,
    );
    expect(runNode(hostedNameGuard, '--root', root).status).toBe(0);
  });

  it.each([
    ActionMode.build,
    ActionMode.push,
    ActionMode.preview,
    ActionMode.merge,
    ActionMode.comment,
    ActionMode.sync,
    ActionMode.release,
  ])('the %s sub-action starts an entry file whose path selects its mode', (mode) => {
    const { distDirectory } = generate();

    const metadata = readFileSync(join(distDirectory, mode, 'action.yml'), 'utf8');
    expect(metadata).toContain('  main: "index.mjs"\n');
    expect(readFileSync(join(distDirectory, mode, 'index.mjs'), 'utf8')).toBe(
      "import '../main.mjs';\n",
    );
    expect(new ActionInputService().resolveMode(join(distDirectory, mode, 'index.mjs'))).toBe(mode);
  });

  it('the root action runs the build entry', () => {
    const { distDirectory } = generate();

    expect(readFileSync(join(distDirectory, 'action.yml'), 'utf8')).toContain(
      '  main: "build/index.mjs"\n',
    );
  });

  it('describes output_dir in the comment sub-action as the download directory, and elsewhere as before', () => {
    const { distDirectory } = generate();

    expect(readFileSync(join(distDirectory, 'comment', 'action.yml'), 'utf8')).toContain(
      `  output_dir:\n    description: ${JSON.stringify(commentOutputDirectoryDescription)}\n`,
    );
    [ActionMode.build, ActionMode.preview].forEach((mode) => {
      expect(readFileSync(join(distDirectory, mode, 'action.yml'), 'utf8')).toContain(
        '  output_dir:\n    description: "Where build outputs are written."\n',
      );
    });
  });

  it('declares preview_comment_author as stainlex-only with no default, so a sub-action gets it only when the workflow sets it', () => {
    const { distDirectory } = generate();

    const metadata = readFileSync(join(distDirectory, 'action.yml'), 'utf8');
    const declaration = metadata.slice(metadata.indexOf('  preview_comment_author:\n')).split('\n');
    expect(declaration[1]).toMatch(/^ {4}description: ".*Stainlex-only.*"$/);
    expect(declaration[2]).toBe('    required: false');
    expect(declaration[3]).not.toMatch(/^ {4}default:/);
  });
});
