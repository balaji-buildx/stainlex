import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { IParityCaseBase } from './i-parity-case-base.js';

/**
 * The adapted build of the derived config: it must exit 0, which means its generated tests passed
 * against Prism.
 */
export interface IBuildCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.build;
}
