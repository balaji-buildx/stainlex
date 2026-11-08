import type { IPropertyModel } from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { TestValueFindingService } from './test-value-finding.service.js';

/**
 * Writes the entries of an object's own properties into a test value (F35): each selected
 * property's value, the discriminator's where one is set, and whether the entry is optional (T8a).
 *
 * @remarks
 * Split from `TestValueObjectService`, which decides which entries an object has; this service gives
 * the selected ones their values, calling back into `scope.renderer.deriveValue` for each.
 */
export class TestValueEntryService {
  /**
   * @param testValueFindingService - gives a property that has no value one with no valid derivation.
   */
  constructor(private readonly testValueFindingService: TestValueFindingService) {}

  /**
   * Sets the entries of the selected own properties, by wire name: the discriminator's value for the
   * discriminator property, else the property's own. The discriminator's value also replaces a
   * composed model's entry of its key, so a model variant an object composes keeps its variant's
   * value (I4).
   *
   * @param entries - the object's entries so far, set in place; an own property replaces an entry of
   *   its key where it stands.
   * @param properties - the selected own properties, in spec order.
   * @param scope - whether optional fields are filled, the writer, and where a refusal is recorded.
   * @param discriminator - the discriminator property to set, or `null`.
   */
  applyOwnEntries(
    entries: Map<string, ITestValueEntry>,
    properties: readonly IPropertyModel[],
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): void {
    const discriminatorEntry = this.toDiscriminatorEntry(discriminator);
    for (const property of properties) {
      const { wireName } = property;
      const value =
        wireName === discriminatorEntry?.wireName
          ? discriminatorEntry.value
          : this.derivePropertyValue(property, scope);
      if (value !== null) {
        const isOptional = scope.includesOptional && !property.isRequired;
        entries.set(wireName, { wireName, value, isOptional });
      }
    }
    if (discriminatorEntry !== null && entries.has(discriminatorEntry.wireName)) {
      entries.set(discriminatorEntry.wireName, discriminatorEntry);
    }
  }

  /** Builds the entry a discriminator setting writes, or `null` when none is set. */
  private toDiscriminatorEntry(
    discriminator: IDiscriminatorSetting | null,
  ): ITestValueEntry | null {
    return discriminator === null
      ? null
      : {
          wireName: discriminator.propertyName,
          value: { kind: TestValueKind.scalar, value: discriminator.value },
          isOptional: false,
        };
  }

  /**
   * Derives one property's value, giving one that has none a value with no valid derivation
   * (`TestValueFindingService.toPropertyValue`).
   */
  private derivePropertyValue(property: IPropertyModel, scope: ITestValueScope): TestValue | null {
    const shapeCount = scope.findings?.shapes.length ?? 0;
    const value = scope.renderer.deriveValue(
      property.type,
      property.wireName,
      scope,
      property.example,
    );
    return this.testValueFindingService.toPropertyValue(property, value, shapeCount, scope);
  }
}
