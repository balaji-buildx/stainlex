import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildClientCoreSdkContext } from '../../test/fixture-model.js';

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

  beforeAll(async () => {
    context = await buildClientCoreSdkContext(repositoryRoot);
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
