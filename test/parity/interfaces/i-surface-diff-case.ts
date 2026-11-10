import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { SurfaceCheck } from '../enums/surface-check.enum.js';
import type { IParityCaseBase } from './i-parity-case-base.js';
import type { ISurfaceClassificationRule } from './i-surface-classification-rule.js';

/**
 * Output parity check 2 (M3 design §3.1): the reference package's public surface against the one
 * stainlex generates from a derived config, each difference classed, the classed list committed.
 */
export interface ISurfaceDiffCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.surface;
  /** The check: the classed list, or parity. */
  check: SurfaceCheck.publicSurfaceDiff | SurfaceCheck.publicSurfaceParity;
  /** The config the generated SDK is built from, a file beside the reference's `stainless.yml`. */
  config: string;
  /** The reference package's name, resolved from `node_modules`; its `src/` gives the layout. */
  referencePackage: string;
  /** The rationale table, in order. */
  rules: readonly ISurfaceClassificationRule[];
  /** The committed classed difference list, a JSON file beside the reference's `stainless.yml`. */
  differencesFile: string;
}
