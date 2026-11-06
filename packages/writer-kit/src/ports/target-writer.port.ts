import type { ISdkModel } from '@stainlex/sdk-model';

import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { ITargetCheckCommand } from '../interfaces/i-target-check-command.js';
import type { ITargetWarning } from '../interfaces/i-target-warning.js';
import type { ITargetWriterContext } from '../interfaces/i-target-writer-context.js';
import type { IUnwritableShape } from '../interfaces/i-unwritable-shape.js';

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
   * Lists every shape of the SDK model this writer cannot write yet, so core reports each one at
   * the SDK-model stage, in `lint` and `build` alike, and does not build the target (design §3C).
   *
   * @param model - the SDK model.
   * @returns the shapes, in model order, each once. Empty means `write` writes every field of the
   *   model this target reads: a model field is written or listed here, never dropped.
   */
  findUnwritableShapes(model: ISdkModel): readonly IUnwritableShape[];
  /**
   * Lists the Warnings this writer raises about what it writes, so core reports each one at the
   * SDK-model stage, in `lint` and `build` alike. A warning never stops the target from being built.
   *
   * @param model - the SDK model.
   * @returns the warnings, in model order, each once.
   */
  findWarnings(model: ISdkModel): readonly ITargetWarning[];
  /**
   * Produces the SDK's files.
   *
   * @param model - the SDK model to render.
   * @param context - generator-level values the model does not carry.
   * @returns every file of the SDK. Order is irrelevant, because the output file writer sorts by path.
   * @remarks
   * Called only for a model with no unwritable shape. A writer may still guard against one with
   * `UnwritableSdkModelException`; reaching that guard means its finder missed the shape.
   */
  write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]>;
}
