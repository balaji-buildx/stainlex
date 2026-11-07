import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { IParityCaseBase } from './i-parity-case-base.js';

/**
 * The compile case (parity gate plan §5, M2; TS-1): the real SDK's own `tests/api-resources` files,
 * compiled with `tsc --noEmit` against an SDK stainlex builds from the full derivation.
 *
 * @remarks
 * It passes only at zero errors and no refusal. The files it leaves out are named in its outcome.
 */
export interface ICompileCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.compile;
  /** The config the SDK is built from, a file beside the reference's `stainless.yml`. */
  config: string;
  /**
   * The `tests/api-resources` files left out, by file name, each for a recorded reason: a test of
   * hand-written `src/lib` helpers (custom code, F37, which stainlex never writes), or a test of a
   * resource the derived config cannot have because `api.md` gives it no heading (OD-51.1).
   */
  excludedFiles: readonly string[];
}
