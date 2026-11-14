import type { IScenario } from '../interfaces/i-scenario.js';
import type { ITargetException } from '../interfaces/i-target-exception.js';

/**
 * The scenario's exception that holds for a target under a build variant and a run variant (M5
 * tasks 401 and 425).
 *
 * @param scenario - the scenario.
 * @param target - the target, such as `go`.
 * @param buildVariant - the build variant, such as `v1`; `undefined` asks for an exception that holds
 *   for every build variant, so only one without a `buildVariant` answers.
 * @param runVariant - the run variant, such as `sync`; `undefined` asks for an exception that holds
 *   for every run variant, so only one without a `runVariant` answers.
 * @returns the first entry of `targetExceptions` naming the target whose `buildVariant` is absent or
 *   is `buildVariant`, and whose `runVariant` is absent or is `runVariant`, or `undefined` when none
 *   does.
 */
export function findTargetException(
  scenario: IScenario,
  target: string,
  buildVariant: string | undefined,
  runVariant: string | undefined,
): ITargetException | undefined {
  return scenario.targetExceptions.find(
    (exception) =>
      exception.target === target &&
      (exception.buildVariant === undefined || exception.buildVariant === buildVariant) &&
      (exception.runVariant === undefined || exception.runVariant === runVariant),
  );
}
