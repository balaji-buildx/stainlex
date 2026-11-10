import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { INodeMigrationConfig, IStainlessConfig } from '@stainlex/config';
import { requirePackageName } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createTypeScriptWriter } from '../../../targets/typescript/src/test-support/sdk-pipeline.spec-support.js';
import { createStubLanguageProfile } from '../../../writer-kit/src/services/language-profile.spec-support.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { MigrationFileService } from './migration-file.service.js';

const acmeFixture = await loadAcmeFixture();

const hostedStainlessChecker = fileURLToPath(
  new URL('../../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

/**
 * Builds a config that is the fixture's with the given `node_migration`.
 *
 * @param nodeMigration - the section to set, or `undefined` for none.
 */
function configWith(nodeMigration: INodeMigrationConfig | undefined): IStainlessConfig {
  const { typescript } = acmeFixture.config.targets ?? {};
  return {
    ...acmeFixture.config,
    targets: {
      ...acmeFixture.config.targets,
      typescript: {
        ...typescript,
        options: {
          ...typescript?.options,
          ...(nodeMigration === undefined ? {} : { node_migration: nodeMigration }),
        },
      },
    },
  };
}

describe('MigrationFileService', () => {
  const { model } = acmeFixture;
  const { languageProfile } = createTypeScriptWriter();
  const service = new MigrationFileService(languageProfile);
  const packageName = requirePackageName(model, languageProfile.target);

  it('node_migration writes MIGRATION.md naming both versions and the package', () => {
    const file = service.build(
      model,
      configWith({ previous_version: '3.1.0', migrated_version: '4.0.0' }),
    );

    expect(file?.path).toBe('MIGRATION.md');
    expect(file?.content).toContain(packageName);
    expect(file?.content).toContain('from version 3.1.0 to version 4.0.0.');
    expect(file?.content.endsWith('\n')).toBe(true);
  });

  it('names only the version it is given', () => {
    const previousOnly = service.build(model, configWith({ previous_version: '3.1.0' }));
    const migratedOnly = service.build(model, configWith({ migrated_version: '4.0.0' }));

    expect(previousOnly?.content).toContain('from version 3.1.0.');
    expect(previousOnly?.content).not.toContain('4.0.0');
    expect(migratedOnly?.content).toContain('to version 4.0.0.');
    expect(migratedOnly?.content).not.toContain('3.1.0');
  });

  it('a blank migrated_version names only the previous version, never "null"', () => {
    const file = service.build(
      model,
      configWith({ previous_version: '3.1.0', migrated_version: ' ' }),
    );

    expect(file?.content).toContain('from version 3.1.0.');
    expect(file?.content).not.toContain('null');
  });

  it('no node_migration writes no MIGRATION.md', () => {
    expect(service.build(model, configWith(undefined))).toBeNull();
    expect(service.build(model, configWith({ migrated_version: '  ' }))).toBeNull();
    expect(
      service.build(model, configWith({ previous_version: '', migrated_version: ' ' })),
    ).toBeNull();
    expect(service.build(model, configWith({ previous_version: '  ' }))).toBeNull();
  });

  it('writes no MIGRATION.md for a target other than the one node_migration belongs to', () => {
    const config = configWith({ previous_version: '3.1.0', migrated_version: '4.0.0' });

    expect(
      new MigrationFileService(createStubLanguageProfile('python')).build(model, config),
    ).toBeNull();
  });

  it('the text holds no hosted-Stainless identifier (P8)', () => {
    const content =
      service.build(model, configWith({ previous_version: '3.1.0', migrated_version: '4.0.0' }))
        ?.content ?? '';
    const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-migration-'));
    writeFileSync(join(temporaryRoot, 'MIGRATION.md'), content);

    try {
      // The checker exits non-zero, which makes execFileSync throw, when it finds an identifier.
      const checkerOutput = execFileSync(
        process.execPath,
        [hostedStainlessChecker, '--root', temporaryRoot],
        { encoding: 'utf8' },
      );

      expect(content).toContain('4.0.0');
      expect(checkerOutput).toContain('No hosted-Stainless identifiers');
    } finally {
      rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });
});
