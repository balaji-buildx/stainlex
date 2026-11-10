/**
 * The kinds of toolchain a target's external command can run on, which decide how the executable is
 * found (see `IToolchain`).
 *
 * @remarks
 * `nodePackage` is stainlex's own Node and the packages installed with it, so it is always present.
 * The others are programs on the user's machine, resolved from an environment variable or `PATH`.
 */
export enum ToolchainKind {
  nodePackage = 'nodePackage',
  python = 'python',
  uv = 'uv',
  go = 'go',
}
