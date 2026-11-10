import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { discoverRuntimes } from '../e2e/e2e-runtime-matrix.js';

/**
 * M3 task 214: the runtime matrix finds Node 22 and Node 20 from environment variables as well as
 * from nvm-windows, so a Linux runner (which has no nvm-windows) can run them. This spec sits in the
 * `unit` project, not beside the matrix, because a spec under `test/e2e` belongs to no CI shard.
 */
describe('discoverRuntimes: Node 22 and Node 20 from the environment (M3 task 214)', () => {
  let scratch = '';

  /** Writes an empty file standing in for a `node` executable and returns its path. */
  function writeFakeNode(name: string): string {
    const executable = join(scratch, name);
    writeFileSync(executable, '');
    return executable;
  }

  /** Looks up one candidate's executable by its name. */
  function executableOf(name: string): string | null | undefined {
    return discoverRuntimes().find((candidate) => candidate.name === name)?.executable;
  }

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'stainlex-matrix-'));
    // No nvm-windows in these cases, whatever machine runs them.
    vi.stubEnv('NVM_HOME', join(scratch, 'no-nvm'));
    vi.stubEnv('LOCALAPPDATA', join(scratch, 'no-local-app-data'));
    vi.stubEnv('STAINLEX_MATRIX_NODE22', '');
    vi.stubEnv('STAINLEX_MATRIX_NODE20', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(scratch, { recursive: true, force: true });
  });

  it('lists the running Node, Node 22, Node 20, Bun and Deno, in that order', () => {
    const names = discoverRuntimes().map(({ name }) => name);

    expect(names).toEqual([
      `node ${process.versions.node.split('.')[0]}`,
      'node 22',
      'node 20',
      'bun',
      'deno',
    ]);
  });

  it('reports Node 22 and Node 20 as absent when no variable and no nvm install names them', () => {
    expect(executableOf('node 22')).toBeNull();
    expect(executableOf('node 20')).toBeNull();
  });

  it('takes each executable from its own variable', () => {
    const node22 = writeFakeNode('node22');
    const node20 = writeFakeNode('node20');
    vi.stubEnv('STAINLEX_MATRIX_NODE22', node22);
    vi.stubEnv('STAINLEX_MATRIX_NODE20', node20);

    expect(executableOf('node 22')).toBe(node22);
    expect(executableOf('node 20')).toBe(node20);
  });

  it('ignores a variable that names a file that does not exist', () => {
    vi.stubEnv('STAINLEX_MATRIX_NODE20', join(scratch, 'missing-node'));

    expect(executableOf('node 20')).toBeNull();
  });

  it('prefers the variable over an nvm install, and falls back to nvm without one', () => {
    const nvmHome = join(scratch, 'nvm');
    const suffix = process.platform === 'win32' ? '.exe' : '';
    mkdirSync(join(nvmHome, 'v20.19.5'), { recursive: true });
    writeFileSync(join(nvmHome, 'v20.19.5', `node${suffix}`), '');
    vi.stubEnv('NVM_HOME', nvmHome);

    expect(executableOf('node 20')).toBe(join(nvmHome, 'v20.19.5', `node${suffix}`));

    const node20 = writeFakeNode('node20');
    vi.stubEnv('STAINLEX_MATRIX_NODE20', node20);

    expect(executableOf('node 20')).toBe(node20);
  });
});
