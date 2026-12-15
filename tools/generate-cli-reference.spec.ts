import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const generator = join(repositoryRoot, 'apps', 'cli', 'tools', 'generate-cli-reference.mjs');
const temporaryRoots: string[] = [];

/**
 * Runs the generator as the gate does, in its own process, against a throwaway repository.
 *
 * @param root the directory whose `docs/cli` is read or written, passed as `--root`
 * @param extraArguments further flags, such as `--check`
 */
function runGenerator(root: string, ...extraArguments: string[]): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [generator, '--root', root, ...extraArguments], {
    encoding: 'utf8',
  });
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })));
});

describe('generate-cli-reference', () => {
  it('fails --check on a missing page or planted drift, changes nothing, and passes once regenerated', async () => {
    const root = await mkdtemp(join(tmpdir(), 'stainlex-cli-reference-spec-'));
    temporaryRoots.push(root);
    const lintPage = join(root, 'docs', 'cli', 'commands', 'lint.md');

    const missingRun = runGenerator(root, '--check');
    expect(missingRun.status).toBe(1);
    expect(missingRun.stdout).toContain('docs/cli/commands/lint.md: stale or missing');
    await expect(readFile(lintPage, 'utf8')).rejects.toThrow();

    expect(runGenerator(root).status).toBe(0);
    expect(runGenerator(root, '--check').status).toBe(0);

    const generated = await readFile(lintPage, 'utf8');
    expect(generated).toMatch(/^---\ntitle: stainlex lint\n/u);
    expect(generated).toContain('group: Get started');
    expect(generated).toContain('## Rules\n\nTODO');
    expect(generated).not.toContain('\r');

    await writeFile(lintPage, generated.replace('group: Get started', 'group: Wrong'));
    expect(runGenerator(root, '--check').status).toBe(1);
    await writeFile(lintPage, generated);

    const handWritten = generated.replace('TODO: write this section.', 'Hand-written text.');
    await writeFile(lintPage, handWritten.replace('`--watch`', '`--watching`'));

    const driftRun = runGenerator(root, '--check');
    expect(driftRun.status).toBe(1);
    expect(driftRun.stdout).toContain('docs/cli/commands/lint.md: stale or missing');
    expect(await readFile(lintPage, 'utf8')).toContain('`--watching`');

    expect(runGenerator(root).status).toBe(0);
    const regenerated = await readFile(lintPage, 'utf8');
    expect(regenerated).toBe(handWritten);
    expect(runGenerator(root, '--check').status).toBe(0);
  }, 180_000);
});
