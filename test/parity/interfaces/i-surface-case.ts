import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { SurfaceCheck } from '../enums/surface-check.enum.js';
import type { IParityCaseBase } from './i-parity-case-base.js';
import type { ISurfaceExpectation } from './i-surface-expectation.js';

/**
 * A check of the generated SDK's exported type names against the real SDK's `api.md`.
 *
 * @remarks
 * Only `api.md` names that the spec has as a component are checked. The others are names the real
 * Stainless config gives (`MessageParam`, for example), which the derived config cannot produce, so
 * they are counted in the case's output and never fail it (proof plan, Review Focus 1).
 */
export interface ISurfaceCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.surface;
  /** What is checked. */
  check: SurfaceCheck.apiMdTypeNames | SurfaceCheck.acronymCasing;
  /**
   * The `api.md` headings in scope, as their path from the top joined by ` > `, for example
   * `Messages > Batches`. A heading matches only by its full path, so `Messages > Batches` never
   * matches `Beta > Messages > Batches`.
   */
  headings: readonly string[];
  /** What the headings must yield, checked before the case's own check. */
  expected: ISurfaceExpectation;
}
