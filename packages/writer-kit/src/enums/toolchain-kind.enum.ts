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
  /**
   * A program the conformance driver's compile command built inside the fixture root: its `command`
   * is the absolute path of that program, run directly with no toolchain in front of it (controller
   * ruling ON-11). It is never resolved through `IToolchain`. Unconfirmed name.
   */
  builtBinary = 'builtBinary',
}
