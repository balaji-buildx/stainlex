import type { ToolchainKind } from '@stainlex/writer-kit';

import type { IExternalToolchain } from '../interfaces/i-external-toolchain.js';

/**
 * The toolchains resolved from the user's machine; `nodePackage` is stainlex's own Node and
 * `builtBinary` a program a driver compile wrote, so neither is one.
 */
export type ExternalToolchainKind = Exclude<
  ToolchainKind,
  ToolchainKind.nodePackage | ToolchainKind.builtBinary
>;

/**
 * Where each external toolchain comes from and how to install it. Python is installed through uv,
 * so its install hint is `uv python install`.
 */
export const externalToolchains: Readonly<Record<ExternalToolchainKind, IExternalToolchain>> = {
  python: {
    tool: 'Python',
    executableNames: ['python3', 'python'],
    environmentVariable: 'STAINLEX_TOOLCHAIN_PYTHON',
    installHint: 'Install it with `uv python install`.',
  },
  uv: {
    tool: 'uv',
    executableNames: ['uv'],
    environmentVariable: 'STAINLEX_TOOLCHAIN_UV',
    installHint: 'Install uv from https://astral.sh/uv.',
  },
  go: {
    tool: 'Go',
    executableNames: ['go'],
    environmentVariable: 'STAINLEX_TOOLCHAIN_GO',
    installHint: 'Install Go from https://go.dev/dl.',
  },
};
