import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { type IToolchain, type IToolCommand, ToolchainKind } from '@stainlex/writer-kit';

import { BaselineCheckUnavailableException } from '../exceptions/baseline-check-unavailable.exception.js';
import type { IToolInvocation } from '../interfaces/i-tool-invocation.js';

const nodeRequire = createRequire(import.meta.url);

/**
 * Works out what to start for a check command: Node with the installed bin for a `nodePackage`
 * command, the toolchain's own executable with the command's arguments for any other kind.
 *
 * @remarks
 * A package bin is found in the toolchain's `node_modules` directory when it names one
 * (`IToolchain.resolveModulesDirectory`, M6 task 596), then by walking the `node_modules`
 * directories above this file, as the check runner does, not through `require.resolve`, because a
 * package's `exports` may hide a bin path.
 *
 * @param toolchain - finds each toolchain's executable.
 * @param command - the command.
 * @returns the executable and its arguments.
 * @throws ToolchainNotFoundException when the command's toolchain is not on the machine.
 * @throws BaselineCheckUnavailableException when a `nodePackage` command's package is not installed.
 */
export function resolveToolInvocation(
  toolchain: IToolchain,
  command: IToolCommand,
): IToolInvocation {
  const executable = toolchain.resolve(command.toolchain);
  if (command.toolchain !== ToolchainKind.nodePackage) {
    return { executable, args: command.args };
  }
  const modulesDirectory = toolchain.resolveModulesDirectory?.() ?? null;
  const installed = [
    ...(modulesDirectory === null ? [] : [modulesDirectory]),
    ...(nodeRequire.resolve.paths(command.command) ?? []),
  ]
    .map((directory) => join(directory, command.command))
    .find((candidate) => existsSync(candidate));
  if (installed === undefined) {
    const toolchainDirectoryNote = modulesDirectory === null ? '' : ` nor in ${modulesDirectory}`;
    throw new BaselineCheckUnavailableException(
      command.command,
      `${command.command} is not installed with stainlex${toolchainDirectoryNote}`,
    );
  }
  return { executable, args: [installed, ...command.args] };
}
