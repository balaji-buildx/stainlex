import type { ISdkModel } from '@stainlex/sdk-model';

import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { IToolCommand } from '../interfaces/i-tool-command.js';

/**
 * A target's conformance driver: the program that runs a scenario's calls through one generated SDK
 * and reports how each ended.
 *
 * @remarks
 * Declared in writer-kit so each target ships its driver within the placement rules, without
 * importing the conformance package (D69). The driver is written beside the fixture's `sdk/`,
 * compiled once per fixture, then run once per scenario.
 */
export interface IConformanceDriver {
  /** The target name this driver answers to, e.g. `typescript`; the same as its writer's. */
  readonly target: string;
  /**
   * The command that compiles the driver with the fixture's SDK, run once per fixture in the fixture
   * root, on the executable its `toolchain` resolves to.
   *
   * @param resolveInstalledPath - finds a package, or a file inside one, in stainlex's own
   *   installation, for an argument that must name an installed path (such as a type root).
   * @returns the command, or `null` for a target that runs its sources directly. For `nodePackage`
   *   its `command` is a package bin specifier, resolved like a check command and run with its
   *   `args`; for any other toolchain the toolchain's executable is run with its `args` alone.
   */
  compileCommand(resolveInstalledPath: (specifier: string) => string): IToolCommand | null;
  /**
   * The driver's files.
   *
   * @param model - the SDK model of the fixture's SDK.
   * @returns the files, with paths relative to the fixture root, beside `sdk/`.
   */
  files(model: ISdkModel): readonly IOutputFile[];
  /**
   * The command that runs the driver for one scenario.
   *
   * @param directory - the fixture root, as an absolute operating-system path.
   * @returns an absolute script, run on the executable its `toolchain` resolves to (for
   * `nodePackage`, the `--runtime` when one is given). The runner appends `<input.json>` and
   * `<report.json>`: the driver reads its input from the first and writes its report to the second.
   */
  runCommand(directory: string): IToolCommand;
}
