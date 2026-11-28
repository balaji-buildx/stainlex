import type { ToolchainKind } from '../enums/toolchain-kind.enum.js';

/**
 * Finds the executable a toolchain runs on, so a target declares a command by kind and never by
 * machine-specific path.
 */
export interface IToolchain {
  /**
   * Resolves a toolchain to its executable.
   *
   * @param kind - the toolchain a command runs on.
   * @returns the absolute path of the executable: Node itself for `nodePackage`; for `npm`, the CLI
   *   script of the npm bundled with that Node, which the caller runs with it; otherwise the program the user has installed.
   * @throws ToolchainNotFoundException when the program is neither named by its environment variable
   *   nor on `PATH`; for `npm`, when the variable names no file and the running Node's distribution
   *   holds no npm CLI script.
   * @throws UnresolvableToolchainException for `builtBinary`, which names no toolchain: its command
   *   is the program, run directly.
   */
  resolve(kind: ToolchainKind): string;

  /**
   * Names the `node_modules` directory that holds the Node packages a check runs on (`typescript`,
   * `jest`, `ts-jest`, the `@types` packages and Prism) when they are not installed beside stainlex:
   * the action on a CI runner, whose workflow installs them (M6 task 596). It is searched before
   * stainlex's own installation. Optional, so a test double that never runs a Node check need not
   * answer.
   *
   * @returns the absolute directory, or `null` when none is named.
   */
  resolveModulesDirectory?(): string | null;
}
