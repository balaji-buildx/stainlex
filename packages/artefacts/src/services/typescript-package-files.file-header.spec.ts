import { Script } from 'node:vm';

import type { ILicenseModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createTypeScriptWriter } from '../../../targets/typescript/src/test-support/sdk-pipeline.spec-support.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { TypeScriptExportsMapService } from './typescript-exports-map.service.js';
import { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

const { model } = await loadAcmeFixture();

/** The header the tests configure: two lines, so a per-line prefix is visible. */
const fileHeader = 'Copyright Acme.\nAll rights reserved.';

const packageFilesService = new TypeScriptPackageFilesService(
  createTypeScriptWriter().languageProfile,
  new TypeScriptExportsMapService(),
);

/** The written source paths the `exports` map reads; the header does not depend on them. */
const sourcePaths = ['src/index.ts'];

/**
 * Builds the package files of the acme model with the settings given.
 *
 * @param settings - the header and licence the model declares.
 */
function buildWith(settings: {
  readonly fileHeader: string | null;
  readonly license?: ILicenseModel;
}): readonly IOutputFile[] {
  return packageFilesService.build(
    {
      ...model,
      client: {
        ...model.client,
        fileHeader: settings.fileHeader,
        license: settings.license ?? model.client.license,
      },
    },
    sourcePaths,
  );
}

/**
 * Finds one file's content by path.
 *
 * @param files - the files written.
 * @param path - the POSIX path to find.
 */
function contentOf(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`${path} was not written`);
  }
  return file.content;
}

describe('TypeScriptPackageFilesService file_header and license (F34)', () => {
  it("package.json's license is Apache-2.0 without settings, and follows settings.license", () => {
    const license = (files: readonly IOutputFile[]): string =>
      (JSON.parse(contentOf(files, 'package.json')) as { license: string }).license;

    expect(license(buildWith({ fileHeader: null }))).toBe('Apache-2.0');
    expect(
      license(
        buildWith({ fileHeader: null, license: { name: 'MIT', contents: null, extension: '' } }),
      ),
    ).toBe('MIT');
    expect(
      license(
        buildWith({
          fileHeader: null,
          license: { name: 'BUSL-1.1', contents: 'Terms', extension: '.md' },
        }),
      ),
    ).toBe('BUSL-1.1');
  });

  it('file_header is the first comment of jest.config.ts', () => {
    const jestConfig = contentOf(buildWith({ fileHeader }), 'jest.config.ts');

    expect(jestConfig.startsWith('// Copyright Acme.\n// All rights reserved.\n\nimport ')).toBe(
      true,
    );
  });

  it('every bash script carries the header as # comments after its shebang, and runs the same', () => {
    const headedFiles = buildWith({ fileHeader });
    const unheadedFiles = buildWith({ fileHeader: null });
    const scripts = headedFiles.filter(
      ({ path }) =>
        path.startsWith('scripts/') && !path.endsWith('.json') && !path.endsWith('.cjs'),
    );

    expect(scripts.map(({ path }) => path)).toEqual([
      'scripts/bootstrap',
      'scripts/build',
      'scripts/build-all',
      'scripts/format',
      'scripts/lint',
      'scripts/mock',
      'scripts/test',
    ]);
    for (const script of scripts) {
      const [shebang, ...rest] = script.content.split('\n');
      expect(shebang, script.path).toBe('#!/usr/bin/env bash');
      expect(rest.slice(0, 4), script.path).toEqual([
        '',
        '# Copyright Acme.',
        '# All rights reserved.',
        '',
      ]);
      expect(rest.slice(4).join('\n'), script.path).toBe(
        contentOf(unheadedFiles, script.path).split('\n').slice(2).join('\n'),
      );
    }
  });

  it('the post-process script carries the header as // comments, so Node still parses it (F21)', () => {
    const path = 'scripts/utils/postprocess-files.cjs';
    const headed = contentOf(buildWith({ fileHeader }), path);

    expect(headed).toBe(
      `// Copyright Acme.
// All rights reserved.

${contentOf(buildWith({ fileHeader: null }), path)}`,
    );
    expect(() => new Script(headed)).not.toThrow();
  });

  it('a script without a shebang gets the header first, and a commented header is not doubled', () => {
    expect(packageFilesService.stampScript('set -e\necho hi\n', fileHeader)).toBe(
      '# Copyright Acme.\n# All rights reserved.\n\nset -e\necho hi\n',
    );
    expect(packageFilesService.stampScript('#!/bin/sh\n\nset -e\n', '# Acme')).toBe(
      '#!/bin/sh\n\n# Acme\n\nset -e\n',
    );
    expect(packageFilesService.stampScript('set -e\n', null)).toBe('set -e\n');
  });

  it('package.json and the tsconfigs carry no header, and no config sets none by default', () => {
    const headedFiles = buildWith({ fileHeader });

    for (const path of [
      'package.json',
      'tsconfig.json',
      'tsconfig.build.json',
      'tsconfig.deno.json',
      'tsconfig.dist-src.json',
    ]) {
      expect(contentOf(headedFiles, path), path).not.toContain('Copyright Acme.');
    }
    expect(buildWith({ fileHeader: null })).toEqual(packageFilesService.build(model, sourcePaths));
    expect(contentOf(buildWith({ fileHeader: null }), 'jest.config.ts')).toMatch(/^import /);
  });
});
