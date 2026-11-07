import type { INodeMigrationConfig, IStainlessConfig } from '@stainlex/config';
import { FileHeaderService } from '@stainlex/target-typescript';
import { describe, expect, it } from 'vitest';

import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { MigrationFileService } from './migration-file.service.js';
import { TypeScriptExportsMapService } from './typescript-exports-map.service.js';
import { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

const acmeFixture = await loadAcmeFixture();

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
  const typeScriptPackageFilesService = new TypeScriptPackageFilesService(
    new FileHeaderService(),
    new TypeScriptExportsMapService(),
  );
  const service = new MigrationFileService(typeScriptPackageFilesService);
  const packageName = typeScriptPackageFilesService.requirePackageName(model);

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

  it('the text holds no stainless-sdks or pkg.stainless.com', () => {
    const content =
      service.build(model, configWith({ previous_version: '3.1.0', migrated_version: '4.0.0' }))
        ?.content ?? '';

    expect(content).not.toContain('stainless-sdks');
    expect(content).not.toContain('pkg.stainless.com');
  });
});
