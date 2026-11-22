import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { computeCacheKey } from './lib/seed-cache.mjs';
import { planPyrightSeed, resolvePyrightEntry, seedCommand } from './seed-pyright.mjs';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

describe('planPyrightSeed', () => {
  it('installs exactly pyright 1.1.399, the Stainless pin, from npm into .cache/pyright', () => {
    const plan = planPyrightSeed(repositoryRoot);

    expect(plan.cacheDirectory).toBe(join(repositoryRoot, '.cache/pyright'));
    expect(plan.version).toBe('1.1.399');
    expect(plan.installCommand).toEqual({
      command: 'npm',
      args: [
        'install',
        '--prefix',
        '.',
        '--save-exact',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        'pyright@1.1.399',
      ],
      cwd: plan.cacheDirectory,
    });
  });

  it('runs the npm package bin, a Node script, from the cache', () => {
    expect(planPyrightSeed(repositoryRoot).entryPath).toBe(
      join(repositoryRoot, '.cache/pyright/node_modules/pyright/index.js'),
    );
    expect(resolvePyrightEntry(repositoryRoot)).toBe(planPyrightSeed(repositoryRoot).entryPath);
    expect(seedCommand).toBe('pnpm seed:pyright');
  });

  describe('its cache key', () => {
    let root: string;

    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'stainlex-seed-pyright-'));
      mkdirSync(join(root, 'tools/seeds'), { recursive: true });
    });

    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
    });

    it('is the pins alone, the same on every platform, and changes with the version', () => {
      writeFileSync(join(root, 'tools/seeds/pyright.txt'), '# pin\npyright@1.1.399\n');
      expect(planPyrightSeed(root).cacheKey).toBe(computeCacheKey(['pyright@1.1.399']));
      writeFileSync(join(root, 'tools/seeds/pyright.txt'), 'pyright@1.1.400\n');
      expect(planPyrightSeed(root).cacheKey).not.toBe(computeCacheKey(['pyright@1.1.399']));
    });
  });
});
