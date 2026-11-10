import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { ToolchainKind } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToolchainNotFoundException } from '../exceptions/toolchain-not-found.exception.js';
import { EnvService } from './env.service.js';
import { ToolchainService } from './toolchain.service.js';

const suffix = process.platform === 'win32' ? '.exe' : '';
const externalKinds = [ToolchainKind.python, ToolchainKind.uv, ToolchainKind.go];
const variableByKind: Readonly<Record<string, string>> = {
  python: 'STAINLEX_TOOLCHAIN_PYTHON',
  uv: 'STAINLEX_TOOLCHAIN_UV',
  go: 'STAINLEX_TOOLCHAIN_GO',
};

/** Writes an executable file and returns its path. */
function writeExecutable(directory: string, name: string): string {
  const path = join(directory, `${name}${suffix}`);
  writeFileSync(path, '#!/bin/sh\n');
  chmodSync(path, 0o755);
  return path;
}

describe('ToolchainService', () => {
  let binDirectory = '';
  const toolchainService = new ToolchainService(new EnvService());

  beforeEach(() => {
    binDirectory = mkdtempSync(join(tmpdir(), 'stainlex-toolchain-'));
    for (const variable of Object.values(variableByKind)) {
      vi.stubEnv(variable, '');
    }
    vi.stubEnv('PATH', binDirectory);
    vi.stubEnv('Path', binDirectory);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(binDirectory, { recursive: true, force: true });
  });

  it('resolves nodePackage to the running Node without touching PATH', () => {
    vi.stubEnv('PATH', '');
    vi.stubEnv('Path', '');

    expect(toolchainService.resolve(ToolchainKind.nodePackage)).toBe(process.execPath);
  });

  it.each(externalKinds)('resolves %s to its first match on PATH', (kind) => {
    const expected = writeExecutable(binDirectory, kind === ToolchainKind.python ? 'python' : kind);

    expect(toolchainService.resolve(kind)).toBe(expected);
  });

  it('the environment variable wins over PATH', () => {
    writeExecutable(binDirectory, 'uv');
    const overrideDirectory = mkdtempSync(join(tmpdir(), 'stainlex-toolchain-override-'));
    try {
      const override = writeExecutable(overrideDirectory, 'custom-uv');
      vi.stubEnv('STAINLEX_TOOLCHAIN_UV', override);

      expect(toolchainService.resolve(ToolchainKind.uv)).toBe(override);
    } finally {
      rmSync(overrideDirectory, { recursive: true, force: true });
    }
  });

  it.each(externalKinds)(
    'a missing %s is a Toolchain/NotFound exception with an install hint, never ENOENT',
    (kind) => {
      let thrown: unknown = null;
      try {
        toolchainService.resolve(kind);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(ToolchainNotFoundException);
      expect(thrown).toMatchObject({ diagnosticCode: 'Toolchain/NotFound', exitCode: 1 });
      const { message } = thrown as Error;
      expect(message).toContain(variableByKind[kind]);
      expect(message).not.toContain('ENOENT');
      const hints: Readonly<Record<string, string>> = {
        python: 'uv python install',
        uv: 'astral.sh',
        go: 'go.dev',
      };
      expect(message).toContain(hints[kind]);
    },
  );

  it('a set variable that names nothing is reported even when PATH has the tool', () => {
    writeExecutable(binDirectory, 'go');
    vi.stubEnv('STAINLEX_TOOLCHAIN_GO', join(binDirectory, 'no-such-go'));

    expect(() => toolchainService.resolve(ToolchainKind.go)).toThrow(ToolchainNotFoundException);
  });

  it('ignores a relative PATH entry', () => {
    vi.stubEnv('PATH', ['.', binDirectory].join(delimiter));
    vi.stubEnv('Path', ['.', binDirectory].join(delimiter));

    expect(() => toolchainService.resolve(ToolchainKind.go)).toThrow(ToolchainNotFoundException);
  });
});
