import type { ITargetWarning } from './i-target-warning.js';
import type { IUnwritableShape } from './i-unwritable-shape.js';

/**
 * What a target writer finds in the SDK model before anything is written, in one pass over it: the
 * shapes it cannot write, which stop the target, and the Warnings it raises about what it writes,
 * which do not (D4 review I2).
 */
export interface ITargetInspection {
  /**
   * The shapes, in model order, each once. Empty means `write` writes every field of the model this
   * target reads: a model field is written or listed here, never dropped.
   */
  shapes: readonly IUnwritableShape[];
  /** The warnings, in model order, each once. */
  warnings: readonly ITargetWarning[];
  /**
   * The names of the `constants.package` values this target does not emit, in config order (F7).
   * Core raises one `Unsupported/ConstantNotEmitted` Note per name, located at its config key, and
   * the target is built as usual. Absent means the target emits every one, as TypeScript does.
   */
  unemittedConstants?: readonly string[];
}
