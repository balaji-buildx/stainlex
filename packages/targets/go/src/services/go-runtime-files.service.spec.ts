import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildClientCoreSdkContext } from '../../test/fixture-model.js';

import { GoSurface } from '../enums/go-surface.enum.js';
import { RuntimeFileInTwoLayersException } from '../exceptions/runtime-file-in-two-layers.exception.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import { GoRuntimeFilesService } from './go-runtime-files.service.js';
import { GoSourceService } from './go-source.service.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/**
 * Writes files under a directory.
 *
 * @param root - the directory.
 * @param files - each file's text by its path from `root`.
 */
function writeFiles(root: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

describe('GoRuntimeFilesService (M5 task 445)', () => {
  let root: string;
  let context: IGoSdkContext;
  let v1Context: IGoSdkContext;

  beforeAll(async () => {
    context = await buildClientCoreSdkContext(repositoryRoot);
    v1Context = await buildClientCoreSdkContext(repositoryRoot, GoSurface.v1);
  });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-runtime-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('lays the common layer and the surface layer onto one path space, sorted', () => {
    writeFiles(root, {
      'common/option/middleware.go': 'package option\n',
      'v2/field.go': 'package stainlexsdk\n',
      'common/default_http_client.go': 'package stainlexsdk\n',
    });
    const service = new GoRuntimeFilesService(new GoSourceService(), root);

    expect(service.listFiles(context, new Map())).toEqual([
      { path: 'default_http_client.go', content: `package ${context.packageName}\n` },
      { path: 'field.go', content: `package ${context.packageName}\n` },
      { path: 'option/middleware.go', content: 'package option\n' },
    ]);
  });

  it('lays the v1 layer instead of the v2 layer for a v1 SDK (M5 task 453)', () => {
    writeFiles(root, {
      'common/option/middleware.go': 'package option\n',
      'v1/internal/param/field.go': 'package param\n',
      'v2/packages/param/param.go': 'package param\n',
    });
    const service = new GoRuntimeFilesService(new GoSourceService(), root);

    expect(service.listFiles(v1Context, new Map()).map(({ path }) => path)).toEqual([
      'internal/param/field.go',
      'option/middleware.go',
    ]);
  });

  it('fills a slot before renaming, so a slot may name the placeholder module path', () => {
    writeFiles(root, {
      'common/internal/x/x.go': 'package x\n\nimport (\n\t// stainlex:slot imports\n)\n',
      'v2/field.go': 'package stainlexsdk\n',
    });
    const service = new GoRuntimeFilesService(new GoSourceService(), root);
    const slots = new Map([['imports', '\t"stainlex.invalid/runtime/internal/param"']]);

    expect(service.listFiles(context, slots)[1]?.content).toBe(
      `package x\n\nimport (\n\t"${context.modulePath}/internal/param"\n)\n`,
    );
  });

  it('ships no Go test file: the runtime tests check the runtime, and no reference SDK has them', () => {
    writeFiles(root, {
      'common/internal/requestconfig/requestconfig.go': 'package requestconfig\n',
      'common/internal/requestconfig/requestconfig_test.go': 'package requestconfig\n',
      'v2/field.go': 'package stainlexsdk\n',
    });
    const service = new GoRuntimeFilesService(new GoSourceService(), root);

    expect(service.listFiles(context, new Map()).map(({ path }) => path)).toEqual([
      'field.go',
      'internal/requestconfig/requestconfig.go',
    ]);
  });

  it('refuses a path that two layers both ship, so no runtime file is kept twice', () => {
    writeFiles(root, {
      'common/internal/apiform/form.go': 'package apiform\n',
      'v2/internal/apiform/form.go': 'package apiform\n',
    });
    const service = new GoRuntimeFilesService(new GoSourceService(), root);

    expect(() => service.listFiles(context, new Map())).toThrow(
      new RuntimeFileInTwoLayersException('internal/apiform/form.go'),
    );
  });
});
