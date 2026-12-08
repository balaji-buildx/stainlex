import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { type IToolchain, type IToolCommand, ToolchainKind } from '@stainlex/writer-kit';

import { BaselineCheckUnavailableException } from '../exceptions/baseline-check-unavailable.exception.js';
import type { IToolInvocation } from '../interfaces/i-tool-invocation.js';

const nodeRequire = createRequire(import.meta.url);

/**
 * Finds a `nodePackage` command's installed bin and says to run it on Node.
 *
 * @remarks
 * A package bin is found in the toolchain's `node_modules` directory when it names one
 * (`IToolchain.resolveModulesDirectory`, M6 task 596), then by walking the `node_modules`
 * directories above this file, as the check runner does, not through `require.resolve`, because a
 * package's `exports` may hide a bin path.
 *
 * @param toolchain - names the toolchain's `node_modules` directory.
 * @param executable - the Node executable the bin runs on.
 * @param command - the command, whose `command` names the package bin.
 * @returns the executable and its arguments.
 * @throws BaselineCheckUnavailableException when the command's package is not installed.
 */
function resolveNodePackageInvocation(
  toolchain: IToolchain,
  executable: string,
  command: IToolCommand,
): IToolInvocation {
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

/**
 * Works out what to start for a check command: Node with the installed bin for a `nodePackage`
 * command, Node with the script for a pyright that resolves to its npm `index.js`, the toolchain's
 * own executable with the command's arguments for any other kind.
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
  if (command.toolchain === ToolchainKind.pyright && executable.toLowerCase().endsWith('.js')) {
    // A seeded pyright is the npm package's `index.js`, a Node script (stack decisions v4, S10, carried from v3).
    return {
      executable: toolchain.resolve(ToolchainKind.nodePackage),
      args: [executable, ...command.args],
    };
  }
  return command.toolchain === ToolchainKind.nodePackage
    ? resolveNodePackageInvocation(toolchain, executable, command)
    : { executable, args: command.args };
}
