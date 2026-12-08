import type { TargetExceptionKind } from '../enums/target-exception-kind.enum.js';

/**
 * One target a scenario is not expected to pass for, and why (F20, M5 design §3.0.4 item 3).
 *
 * @remarks
 * Every exception is listed in the lane proof and on its owner's F-page. One whose scenario passes
 * for its target fails the run with `Conformance/ExceptionNowPasses`, so a stale one cannot linger.
 */
export interface ITargetException {
  /** The target, such as `go`. */
  target: string;
  /** Whether the scenario does not apply to the target, or the target's writer refuses its fixture. */
  kind: TargetExceptionKind;
  /** The feature or phase that owns lifting it, such as `F21`. */
  owner: string;
  /** Why, in one phrase, such as `browser-only`. */
  reason: string;
  /**
   * The one build variant it holds for, such as Go's `v1`; absent, it holds for every build variant
   * (M5 Go plan, correction 4).
   */
  buildVariant?: string;
  /**
   * The one run variant it holds for, such as Python's `sync`; absent, it holds for every run
   * variant, as `buildVariant` does. A `notWritten` exception names none: a refused build fails every
   * run variant.
   */
  runVariant?: string;
}
