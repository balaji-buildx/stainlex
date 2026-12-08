import type { IArrayTypeReference } from '@stainlex/sdk-model';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { TestValue } from '../interfaces/i-test-value.js';

import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';

/**
 * Derives the value a list takes in a generated endpoint test (F35): `max(minItems, 1)` copies of
 * the element's value, cut to `maxItems`.
 *
 * @remarks
 * Split out of `TestValueDeriverService` (R33). It holds only list rules; the element's own value comes
 * from the scope's renderer, so this service never holds the service that uses it, as
 * `TestValueObjectService` does not. Unions stay with `TestValueDeriverService` and
 * `TestValueVariantService`. Behaviour is unchanged by the split. The name is UNCONFIRMED.
 */
export class TestValueListService {
  /**
   * @param parts - the services that record what no value satisfies and find what pruning blocks;
   *   this service uses `testValueFindingService` and `testValueOmissionService`.
   */
  constructor(private readonly parts: ITestValueParts) {}

  /**
   * Gives a list `max(minItems, 1)` elements, cut to `maxItems`, each the element's value, and none
   * for `maxItems` of `0`.
   *
   * @param type - the list type.
   * @param name - the property or parameter the value is for, which a string element takes as its text.
   * @param scope - whether optional fields are filled, the SDK model, the models in progress and
   *   the renderer that gives the element its value.
   * @returns the list, or a value with no valid derivation (T11, D4; ruling D4-b) when the schema
   *   asks for elements that no value can be given: a `minItems` above `maxItems`, or an element with
   *   no finite value; `null` when the element already recorded its own finding.
   */
  deriveArrayValue(
    type: IArrayTypeReference,
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    const { minItems, maxItems } = type;
    if (minItems !== null && maxItems !== null && minItems > maxItems) {
      return this.parts.testValueFindingService.toOmittedValue(
        name,
        `a list of at least ${String(minItems)} items and at most ${String(maxItems)}`,
        scope,
      );
    }
    const count = Math.min(Math.max(minItems ?? 0, 1), maxItems ?? Infinity);
    return count === 0
      ? { kind: TestValueKind.list, items: [] }
      : this.deriveListItems(type, count, name, scope);
  }

  /**
   * Gives a list `count` copies of the element's value. An element with no finite value gives an
   * empty list when the list may be empty, else no valid derivation. An element with no valid value (one that
   * pruning blocks, T11) also gives an empty list when the list may be empty; otherwise the list
   * holds it, and pruning blocks the list (D4 review I1).
   */
  private deriveListItems(
    type: IArrayTypeReference,
    count: number,
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    const shapeCount = scope.findings?.shapes.length ?? 0;
    const item = scope.renderer.deriveValue(type.items, name, scope);
    if (item === null) {
      return this.refuseValuelessItems(type, name, shapeCount, scope);
    }
    const isItemBlocked = this.parts.testValueOmissionService.pruneValue(item).result === null;
    return isItemBlocked && (type.minItems ?? 0) === 0
      ? { kind: TestValueKind.list, items: [] }
      : { kind: TestValueKind.list, items: Array<TestValue>(count).fill(item) };
  }

  /**
   * Handles a list whose element has no finite value: an empty list when the list may be empty, else
   * a value with no valid derivation (ruling D4-b), or `null` when the element already recorded its
   * own finding.
   */
  private refuseValuelessItems(
    type: IArrayTypeReference,
    name: string,
    shapeCount: number,
    scope: ITestValueScope,
  ): TestValue | null {
    const minItems = type.minItems ?? 0;
    if (minItems === 0) {
      return { kind: TestValueKind.list, items: [] };
    }
    const isItemRecorded = (scope.findings?.shapes.length ?? 0) > shapeCount;
    return isItemRecorded
      ? null
      : this.parts.testValueFindingService.toOmittedValue(
          name,
          `a list of at least ${String(minItems)} items whose item has no finite value`,
          scope,
        );
  }
}
