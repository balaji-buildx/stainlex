import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { IExpectedRefusal } from './i-expected-refusal.js';
import type { IParityCaseBase } from './i-parity-case-base.js';

/**
 * A build of the adapted spec with a small config variant, which stainlex must refuse rather than
 * write code that cannot work.
 */
export interface IRefuseCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.refuse;
  /**
   * The variant's `resources` block, in YAML. It replaces the derived config's own, and everything
   * else in the derived config is kept.
   */
  resourcesYaml: string;
  /** The refusal the build must report. */
  expectedRefusal: IExpectedRefusal;
}
