import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { denoSetupMarkerName } from '../constants/deno-setup.constant.js';
import type { IDenoSetupTarget } from '../interfaces/i-deno-setup-target.js';
import { findForeignDirectory, toNpmRegistryUrl } from './deno-setup.function.js';

describe('findForeignDirectory (R2, task 1114)', () => {
  let root: string;

  /** A target whose binary directory is missing and whose `DENO_DIR` is the given path. */
  const createTarget = (denoDirectory: string): IDenoSetupTarget => ({
    archiveUrl: 'http://127.0.0.1:9/deno.zip',
    archiveSha256: '0'.repeat(64),
    binaryDirectory: join(root, 'deno', '2.9.8', 'linux-x64'),
    denoPath: join(root, 'deno', '2.9.8', 'linux-x64', 'deno'),
    denoDirectory,
    npmRegistry: 'http://127.0.0.1:9/',
    setupKey: 'key',
  });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-foreign-directory-spec-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('accepts a missing, an empty or a marked directory', async () => {
    expect(await findForeignDirectory(createTarget(join(root, 'missing')))).toBeNull();
    mkdirSync(join(root, 'empty'));
    expect(await findForeignDirectory(createTarget(join(root, 'empty')))).toBeNull();
    mkdirSync(join(root, 'marked'));
    writeFileSync(join(root, 'marked', denoSetupMarkerName), 'old key');
    writeFileSync(join(root, 'marked', 'npm.txt'), 'cached');
    expect(await findForeignDirectory(createTarget(join(root, 'marked')))).toBeNull();
  });

  it('refuses a directory with unmarked contents', async () => {
    mkdirSync(join(root, 'home'));
    writeFileSync(join(root, 'home', 'keep.txt'), 'mine');
    expect(await findForeignDirectory(createTarget(join(root, 'home')))).toBe(join(root, 'home'));
  });

  it('refuses a path it cannot read as a directory, such as a regular file', async () => {
    writeFileSync(join(root, 'notes.txt'), 'mine');
    expect(await findForeignDirectory(createTarget(join(root, 'notes.txt')))).toBe(
      join(root, 'notes.txt'),
    );
  });
});

describe('toNpmRegistryUrl (R2)', () => {
  it.each([
    ['the npm registry when unset', null, 'https://registry.npmjs.org/'],
    [
      'a URL that already ends in a slash, unchanged',
      'http://127.0.0.1:4874/npm/',
      'http://127.0.0.1:4874/npm/',
    ],
    [
      'a URL with no path, given the root path',
      'https://mirror.example:8443',
      'https://mirror.example:8443/',
    ],
    [
      'a path without its slash, given one',
      'http://127.0.0.1:4874/mirror',
      'http://127.0.0.1:4874/mirror/',
    ],
    [
      'a query and a fragment, kept after the slash on the path',
      'https://mirror.example/npm?token=abc#frag',
      'https://mirror.example/npm/?token=abc#frag',
    ],
    ['a text that is not a URL, given a slash for deno cache to refuse', 'not a url', 'not a url/'],
  ])('maps %s', (_name, registry, expected) => {
    expect(toNpmRegistryUrl(registry)).toBe(expected);
  });
});
