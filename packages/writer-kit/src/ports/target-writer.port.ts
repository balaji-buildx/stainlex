import type { ISdkModel } from '@stainlex/sdk-model';

import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { ITargetCheckCommand } from '../interfaces/i-target-check-command.js';
import type { ITargetWriterContext } from '../interfaces/i-target-writer-context.js';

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
  /** The commands that lint and test this target's output, run by the check runner in order. */
  readonly checkCommands: readonly ITargetCheckCommand[];
  /**
   * Produces the SDK's files.
   *
   * @param model - the SDK model to render.
   * @param context - generator-level values the model does not carry.
   * @returns every file of the SDK. Order is irrelevant, because the output file writer sorts by path.
   */
  write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]>;
}
