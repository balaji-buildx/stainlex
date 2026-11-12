import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import type { IMigrateOutcome } from '../interfaces/i-migrate-outcome.js';
import { MigrationRewriteKind } from '@stainlex/migrate';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/** A config already in the YAML printer's form, so only the two rewrites change a byte. */
const configNeedingBoth = [
  '# yaml-language-server: $schema=https://app.stainless.com/config.schema.json',
  'organization: { name: acme }',
  'targets:',
  '  node:',
  '    # kept',
  '    package_name: acme',
  '    edition: node.2025-10-08',
  '',
].join('\n');

const configAfterBoth = [
  '# yaml-language-server: $schema=.stainlex/config.schema.json',
  'organization: { name: acme }',
  'targets:',
  '  typescript:',
  '    # kept',
  '    package_name: acme',
  '',
].join('\n');

/** `migrate --write` through the real pipeline, on copies of the acme fixture. */
describe('migrate --write', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-migrate-write-'));
  let counter = 0;

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /** Copies the fixture and replaces its config; returns the directory and the config's path. */
  function prepare(config: string): { directory: string; configPath: string } {
    counter += 1;
    const directory = join(temporaryRoot, `project-${String(counter)}`);
    cpSync(fixtureDirectory, directory, { recursive: true });
    const configPath = join(directory, 'stainless.yml');
    writeFileSync(configPath, config);
    return { directory, configPath };
  }

  async function migrate(directory: string, isWrite: boolean): Promise<IMigrateOutcome> {
    return createStainlexCore({
      clock: { now: () => new Date(0) },
      random: { nextFloat: () => 0.5 },
    }).migrate({
      startDirectory: directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      isWrite,
    });
  }

  function sha256(path: string): string {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
  }

  it('applies both rewrites and changes no other byte', async () => {
    const { directory, configPath } = prepare(configNeedingBoth);

    const unwritten = await migrate(directory, false);
    expect(readFileSync(configPath, 'utf8')).toBe(configNeedingBoth);
    expect(unwritten.appliedRewrites).toEqual([]);

    const outcome = await migrate(directory, true);

    expect(outcome.appliedRewrites).toEqual([
      MigrationRewriteKind.nodeTarget,
      MigrationRewriteKind.schemaComment,
    ]);
    expect(readFileSync(configPath, 'utf8')).toBe(configAfterBoth);
    expect((await migrate(directory, true)).appliedRewrites).toEqual([]);
  });

  it('keeps CRLF line endings', async () => {
    const { directory, configPath } = prepare(configNeedingBoth.replaceAll('\n', '\r\n'));

    await migrate(directory, true);

    expect(readFileSync(configPath, 'utf8')).toBe(configAfterBoth.replaceAll('\n', '\r\n'));
  });

  it('leaves a config needing neither at the same SHA-256', async () => {
    const { directory, configPath } = prepare(
      readFileSync(join(fixtureDirectory, 'stainless.yml'), 'utf8').replace(
        /^#.*\n/u,
        '# yaml-language-server: $schema=./own.schema.json\n',
      ),
    );
    const before = sha256(configPath);

    const outcome = await migrate(directory, true);

    expect(outcome.appliedRewrites).toEqual([]);
    expect(sha256(configPath)).toBe(before);
  });

  it('does not rename targets.node when targets.typescript is also set', async () => {
    const both = `${configNeedingBoth}  typescript: { package_name: acme }\n`;
    const { directory, configPath } = prepare(both);

    const outcome = await migrate(directory, true);

    expect(outcome.isFailing).toBe(true);
    expect(outcome.appliedRewrites).toEqual([MigrationRewriteKind.schemaComment]);
    expect(readFileSync(configPath, 'utf8')).toBe(
      both.replace('https://app.stainless.com/config.schema.json', '.stainlex/config.schema.json'),
    );
  });
});
