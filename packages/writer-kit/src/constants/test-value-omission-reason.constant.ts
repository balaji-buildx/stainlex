/**
 * The reasons the test-value deriver gives two values with no valid derivation (T11, D4), declared
 * once so a target that rewords one for its own cause (Python's type reader, task 474 n4) imports
 * them instead of copying their text (task 431).
 */

/**
 * The reason a property with no finite value is given (`TestValueFindingService.toPropertyValue`):
 * a model that contains itself, cut at its second appearance (rulings D4-a, D4-b).
 */
export const noFiniteValueReason =
  'a value with no finite value, such as a model that contains itself';

/**
 * Words an object whose `required` names properties it does not declare
 * (`FieldSelectionService.applyConstraints`, ruling D2-c).
 *
 * @param names - the undeclared required names, in their order.
 * @returns the reason, worded to follow `is`.
 */
export const describeUndeclaredRequired = (names: readonly string[]): string =>
  `an object whose required ${names.join(', ')} no property declares`;
