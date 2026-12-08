import type { ISdkModel } from '@stainlex/sdk-model';

import type { ICheckConfigContext } from '../interfaces/i-check-config-context.js';
import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { ITargetCheckCommand } from '../interfaces/i-target-check-command.js';
import type { ITargetInspection } from '../interfaces/i-target-inspection.js';
import type { ITargetWriterContext } from '../interfaces/i-target-writer-context.js';
import type { TargetReleaseState } from '../enums/target-release-state.enum.js';
import type { IToolCommand } from '../interfaces/i-tool-command.js';
import type { ILanguageProfile } from './language-profile.port.js';

/**
 * Turns the SDK model into the files of one target language's SDK.
 *
 * @remarks
 * The SDK model is the writer's only input: a writer never reads the spec or `stainless.yml`, which
 * keeps the meaning of the config in one place. A writer returns its files in memory and does not
 * touch the disk, so the caller can format, check and then commit them atomically.
 */
export interface ITargetWriter {
  /** The target name this writer answers to, e.g. `typescript`. Unique across registered writers. */
  readonly target: string;
  /**
   * Whether the target is shipped or in preview (ruling ON-22): only a shipped target is built by
   * `build`, `lint` and `watch`; a preview one is built only for its own conformance run.
   */
  readonly releaseState: TargetReleaseState;
  /**
   * The type names this writer's output names unqualified inside the members of the types it
   * declares, for example TypeScript's `Array<T>` and `Record<string, T>`.
   *
   * @remarks
   * Nested type naming (F7) never gives a nested type one of these names, because inside its
   * namespace it would hide the global. Core takes the sorted union of the generated writers' names
   * (D46, D52). A declared model keeps its name: the writer qualifies the global instead.
   */
  readonly reservedTypeNames: readonly string[];
  /** The commands that lint and test this target's output, run by the check runner in order. */
  readonly checkCommands: readonly ITargetCheckCommand[];
  /**
   * The command that type-checks the README's code blocks against the SDK, run from the check-only
   * config directory over the units core writes to `readmeUnitDirectory`; `null` when the target's
   * README is not checked (F34 Gate TS-6, OD-61).
   *
   * @remarks
   * Its `command` is resolved as a check command's is, and the check-only configs it reads come
   * from `buildCheckConfigFiles`.
   */
  readonly readmeCheckCommand: IToolCommand | null;
  /**
   * The target's naming, literal and layout rules, which the README and `api.md` read so they
   * match what this writer writes.
   */
  readonly languageProfile: ILanguageProfile;
  /**
   * Inspects the SDK model in one pass: the shapes this writer cannot write yet, and the Warnings
   * it raises about what it writes. Core reports both at the SDK-model stage, in `lint` and `build`
   * alike, and does not build a target with any shape (design §3C); a warning never stops it.
   *
   * @param model - the SDK model.
   * @returns the shapes and the warnings.
   */
  inspect(model: ISdkModel): ITargetInspection;
  /**
   * Produces the SDK's files.
   *
   * @param model - the SDK model to render.
   * @param context - generator-level values the model does not carry.
   * @returns every file of the SDK, its package manifest and build files included. Order is
   *   irrelevant, because the output file writer sorts by path.
   * @remarks
   * Called only for a model with no unwritable shape. A writer may still guard against one with
   * `UnwritableSdkModelException`; reaching that guard means its finder missed the shape.
   */
  write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]>;
  /**
   * Builds the configs the target's check commands run with, held outside the SDK's tree, so the
   * checks find their toolchain in stainlex's installation rather than above the SDK (ruling G42).
   *
   * @param model - the SDK model.
   * @param context - the SDK directory, the directory these configs go in, and the toolchain.
   * @returns the configs, with paths relative to `context.configDirectory`; none when the target's
   *   checks run inside its own output.
   */
  buildCheckConfigFiles(model: ISdkModel, context: ICheckConfigContext): readonly IOutputFile[];
}
