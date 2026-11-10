import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';

import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';

import { externalToolchains } from '../constants/external-toolchains.constant.js';
import { ToolchainNotFoundException } from '../exceptions/toolchain-not-found.exception.js';
import { UnresolvableToolchainException } from '../exceptions/unresolvable-toolchain.exception.js';
import type { IExternalToolchain } from '../interfaces/i-external-toolchain.js';
import type { EnvService } from './env.service.js';

/** Windows finds a program by its `.exe`, so the extension is part of the file searched for. */
const executableSuffix = process.platform === 'win32' ? '.exe' : '';

/**
 * A path inside a `WindowsApps` directory: Windows puts App Execution Alias stubs there, such as the
 * `python.exe` that opens the Microsoft Store when Python is not installed.
 */
const appExecutionAliasPattern = /[\\/]WindowsApps[\\/]/i;

/**
 * Resolves the executable each toolchain runs on (`IToolchain`).
 *
 * @remarks
 * - `nodePackage` is `process.execPath`: a TypeScript command runs on the Node that runs stainlex.
 * - `builtBinary` names no toolchain (its command is the program), so asking for it is a wiring
 *   fault in stainlex: `UnresolvableToolchainException`.
 * - Python, uv and Go come from `STAINLEX_TOOLCHAIN_PYTHON`, `_UV` or `_GO` when set, otherwise the
 *   first match on `PATH`. A variable that is set wins even when it names nothing, so a typo is
 *   reported rather than silently replaced by another install. On Windows the override must carry
 *   its extension (`python.exe`), or it names no file and throws.
 * - A zero-byte file or one under `WindowsApps` is a Microsoft Store alias stub, not a program: it is
 *   skipped, so a machine without Python is `Toolchain/NotFound` and not a failed spawn.
 * - Nothing is spawned and the network is never read. A missing program is a
 *   `ToolchainNotFoundException`, never an `ENOENT` from a later spawn.
 */
export class ToolchainService implements IToolchain {
  /**
   * @param envService - the one reader of the process environment.
   */
  constructor(private readonly envService: EnvService) {}

  /** {@inheritDoc IToolchain.resolve} */
  resolve(kind: ToolchainKind): string {
    if (kind === ToolchainKind.nodePackage) {
      return process.execPath;
    }
    if (kind === ToolchainKind.builtBinary) {
      throw new UnresolvableToolchainException(kind);
    }
    const toolchain = externalToolchains[kind];
    const environment = this.envService.resolveChildEnvironment({});
    const override = environment[toolchain.environmentVariable];
    const found =
      override === undefined || override === ''
        ? this.findOnPath(toolchain, this.readPath(environment))
        : this.toExecutablePath(resolve(override));
    if (found === null) {
      throw new ToolchainNotFoundException(toolchain);
    }
    return found;
  }

  /**
   * Finds the first of a toolchain's program names in the `PATH` directories, in order.
   *
   * @param toolchain - the toolchain searched for.
   * @param pathValue - the `PATH` value.
   * @returns the absolute path of the first executable file, or `null` when none is there.
   */
  private findOnPath(toolchain: IExternalToolchain, pathValue: string): string | null {
    const directories = pathValue.split(delimiter).filter((directory) => isAbsolute(directory));
    for (const directory of directories) {
      for (const name of toolchain.executableNames) {
        const found = this.toExecutablePath(join(directory, `${name}${executableSuffix}`));
        if (found !== null) {
          return found;
        }
      }
    }
    return null;
  }

  /**
   * Reads `PATH` under whichever spelling the platform gives it (Windows writes `Path`).
   *
   * @param environment - the process environment.
   * @returns the `PATH` value, empty when there is none.
   */
  private readPath(environment: NodeJS.ProcessEnv): string {
    const key = Object.keys(environment).find((name) => name.toUpperCase() === 'PATH');
    return key === undefined ? '' : (environment[key] ?? '');
  }

  /**
   * Checks that a path is an executable file and not a Microsoft Store alias stub.
   *
   * @param candidate - an absolute path.
   * @returns the path when it is a real file the process may execute, otherwise `null`.
   */
  private toExecutablePath(candidate: string): string | null {
    try {
      const stats = statSync(candidate);
      if (!stats.isFile() || stats.size === 0 || appExecutionAliasPattern.test(candidate)) {
        return null;
      }
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      return null;
    }
  }
}
