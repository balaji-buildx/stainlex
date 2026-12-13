import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { copyWorkspaceAssets } from './lib/ship-assets.mjs';

describe('ship-assets', () => {
  let temporaryRoot: string;
  let repositoryRoot: string;
  let outDirectory: string;

  beforeAll(() => {
    temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-ship-assets-'));
    repositoryRoot = join(temporaryRoot, 'repository');
    outDirectory = join(temporaryRoot, 'dist');
    mkdirSync(join(repositoryRoot, 'packages/a/runtime'), { recursive: true });
    mkdirSync(join(repositoryRoot, 'packages/b/runtime'), { recursive: true });
    writeFileSync(join(repositoryRoot, 'packages/a/runtime/file.txt'), 'a');
    writeFileSync(join(repositoryRoot, 'packages/b/runtime/file.txt'), 'b');
  });

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it('ships only the paths it is given', async () => {
    await copyWorkspaceAssets(repositoryRoot, outDirectory, ['packages/a/runtime']);

    expect(existsSync(join(outDirectory, 'tree/packages/a/runtime/file.txt'))).toBe(true);
    expect(existsSync(join(outDirectory, 'tree/packages/b'))).toBe(false);
  });
});
