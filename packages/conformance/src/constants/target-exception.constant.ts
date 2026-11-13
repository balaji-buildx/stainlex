import type { IScenario } from '../interfaces/i-scenario.js';
import type { ITargetException } from '../interfaces/i-target-exception.js';

/**
 * The build variant a run builds each fixture under while a driver declares none of its own: the
 * one variant every driver has until the driver port v2 lists them (M5 tasks 401 and 402).
 */
export const defaultBuildVariant = 'default';

/**
 * The scenario's exception that holds for a target under a build variant (M5 task 401).
 *
 * @param scenario - the scenario.
 * @param target - the target, such as `go`.
 * @param buildVariant - the build variant, such as `v1`; `undefined` asks for an exception that holds
 *   for every build variant, so only one without a `buildVariant` answers.
 * @returns the first entry of `targetExceptions` naming the target whose `buildVariant` is absent or
 *   is `buildVariant`, or `undefined` when none does.
 */
export function findTargetException(
  scenario: IScenario,
  target: string,
  buildVariant: string | undefined,
): ITargetException | undefined {
  return scenario.targetExceptions.find(
    (exception) =>
      exception.target === target &&
      (exception.buildVariant === undefined || exception.buildVariant === buildVariant),
  );
}
