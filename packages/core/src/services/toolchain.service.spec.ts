import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { ToolchainKind } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { externalToolchains } from '../constants/external-toolchains.constant.js';
import { ToolchainNotFoundException } from '../exceptions/toolchain-not-found.exception.js';
import { EnvService } from './env.service.js';
import { ToolchainService } from './toolchain.service.js';

const suffix = process.platform === 'win32' ? '.exe' : '';
const externalKinds = [ToolchainKind.python, ToolchainKind.uv, ToolchainKind.go] as const;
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
    for (const toolchain of Object.values(externalToolchains)) {
      vi.stubEnv(toolchain.environmentVariable, '');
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
      const resolveMissing = (): string => toolchainService.resolve(kind);

      expect(resolveMissing).toThrow(ToolchainNotFoundException);
      expect(resolveMissing).toThrow(externalToolchains[kind].environmentVariable);
      expect(resolveMissing).toThrow(externalToolchains[kind].installHint);
      expect(resolveMissing).not.toThrow('ENOENT');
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

  it('skips a Microsoft Store alias stub and finds the next real python', () => {
    const storeDirectory = join(binDirectory, 'Microsoft', 'WindowsApps');
    mkdirSync(storeDirectory, { recursive: true });
    writeExecutable(storeDirectory, 'python3');
    writeExecutable(storeDirectory, 'python');
    const emptyDirectory = join(binDirectory, 'empty');
    mkdirSync(emptyDirectory);
    writeFileSync(join(emptyDirectory, `python${suffix}`), '');
    chmodSync(join(emptyDirectory, `python${suffix}`), 0o755);
    const realDirectory = join(binDirectory, 'real');
    mkdirSync(realDirectory);
    const real = writeExecutable(realDirectory, 'python');
    const searched = [storeDirectory, emptyDirectory];
    vi.stubEnv('PATH', [...searched, realDirectory].join(delimiter));
    vi.stubEnv('Path', [...searched, realDirectory].join(delimiter));

    expect(toolchainService.resolve(ToolchainKind.python)).toBe(real);

    vi.stubEnv('PATH', searched.join(delimiter));
    vi.stubEnv('Path', searched.join(delimiter));

    expect(() => toolchainService.resolve(ToolchainKind.python)).toThrow(
      ToolchainNotFoundException,
    );
  });
});
