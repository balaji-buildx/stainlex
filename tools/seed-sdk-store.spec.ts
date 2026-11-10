import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { planSeed, seedCacheKeyInputs } from './seed-sdk-store.mjs';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

describe('planSeed', () => {
  const scratchRoot = join(repositoryRoot, '..', 'scratch-seed');
  const plan = planSeed(repositoryRoot, scratchRoot);

  it('builds the readme fixture with the built CLI, then installs a copy of its output', () => {
    expect(plan.fixtureDirectory).toBe(join(repositoryRoot, 'test/fixtures/readme'));
    expect(plan.buildCommand.args).toEqual([
      join(repositoryRoot, 'apps/cli/dist/main.js'),
      'build',
      '--skip-tests',
    ]);
    expect(plan.buildCommand.cwd).toBe(join(scratchRoot, 'fixture'));
    expect(plan.generatedOutputPath).toBe(join(scratchRoot, 'fixture', 'out/typescript'));
  });

  it('installs with the SDK own bootstrap, in a directory outside the repository', () => {
    expect(plan.installCommand).toEqual({
      command: 'bash',
      args: ['scripts/bootstrap'],
      cwd: plan.sdkPath,
    });
    expect(plan.sdkPath).toBe(join(scratchRoot, 'acme-typescript'));
  });
});

describe('seedCacheKeyInputs', () => {
  it('is exactly what the CI cache key hashes, and each input exists', () => {
    const workflow = readFileSync(join(repositoryRoot, '.github/workflows/ci.yml'), 'utf8');
    const hashed = seedCacheKeyInputs.map((path) => `'${path}'`).join(', ');
    expect(workflow).toContain(`hashFiles(${hashed})`);
    for (const path of seedCacheKeyInputs) {
      expect(() => readFileSync(join(repositoryRoot, path))).not.toThrow();
    }
  });
});
