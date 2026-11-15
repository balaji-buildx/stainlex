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
}
