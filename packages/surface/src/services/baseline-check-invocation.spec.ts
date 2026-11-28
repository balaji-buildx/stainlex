import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { BaselineCheckUnavailableException } from '../exceptions/baseline-check-unavailable.exception.js';
import { resolveToolInvocation } from './baseline-check-invocation.js';

/**
 * The baseline check's tool lookup, with a toolchain `node_modules` directory (M6 task 596): the action
 * on a CI runner has no `node_modules` beside it, so its workflow names one.
 */
describe('resolveToolInvocation', () => {
  let modulesDirectory = '';

  beforeEach(() => {
    modulesDirectory = join(mkdtempSync(join(tmpdir(), 'stainlex-baseline-tool-')), 'node_modules');
  });

  afterEach(() => {
    rmSync(join(modulesDirectory, '..'), { recursive: true, force: true });
  });

  it('finds a Node package bin in the toolchain modules directory first', () => {
    const bin = join(modulesDirectory, 'typescript', 'bin', 'tsc');
    mkdirSync(join(bin, '..'), { recursive: true });
    writeFileSync(bin, '');
    const toolchain: IToolchain = {
      resolve: () => process.execPath,
      resolveModulesDirectory: () => modulesDirectory,
    };

    const invocation = resolveToolInvocation(toolchain, {
      command: 'typescript/bin/tsc',
      toolchain: ToolchainKind.nodePackage,
      args: ['--noEmit'],
    });

    expect(invocation).toEqual({ executable: process.execPath, args: [bin, '--noEmit'] });
  });

  it('still refuses a package found in neither place', () => {
    const toolchain: IToolchain = {
      resolve: () => process.execPath,
      resolveModulesDirectory: () => modulesDirectory,
    };

    expect(() =>
      resolveToolInvocation(toolchain, {
        command: 'no-such-package/bin/x',
        toolchain: ToolchainKind.nodePackage,
        args: [],
      }),
    ).toThrow(BaselineCheckUnavailableException);
    expect(() =>
      resolveToolInvocation(toolchain, {
        command: 'no-such-package/bin/x',
        toolchain: ToolchainKind.nodePackage,
        args: [],
      }),
    ).toThrow(`no-such-package/bin/x is not installed with stainlex nor in ${modulesDirectory}`);
  });
});
