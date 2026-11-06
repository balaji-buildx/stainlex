import { TransformCommand } from '../enums/transform-command.enum.js';
import type { ITransformCommandArguments } from '../interfaces/i-transform-command-arguments.js';

/**
 * Each transform command's arguments, from the Stainless transforms reference
 * (https://www.stainless.com/docs/openapi/transforms/reference/, retrieved 2026-10-28).
 *
 * @remarks
 * The one table the transform stage reads to tell a known command from an unknown one, and to
 * infer the command of an entry that has none: a command fits when the entry has all of its
 * required arguments and nothing it does not read. Keyed in the reference's order, so the
 * inference visits commands deterministically.
 */
export const transformCommandArguments: Readonly<
  Record<TransformCommand, ITransformCommandArguments>
> = {
  [TransformCommand.update]: { required: ['target', 'value'], optional: ['template'] },
  [TransformCommand.append]: { required: ['target', 'value'], optional: [] },
  [TransformCommand.merge]: { required: ['target', 'value'], optional: [] },
  [TransformCommand.remove]: { required: ['target'], optional: ['keys'] },
  [TransformCommand.copy]: { required: ['from', 'to'], optional: [] },
  [TransformCommand.move]: { required: ['from', 'to'], optional: [] },
};
