import type { IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { ITestValueContext } from './i-test-value-context.js';
import type { TestValue } from './i-test-value.js';

/**
 * Gives a value to any type: the entry point `TestValueObjectService` recurses through for each
 * property it fills, implemented by `TestValueDeriverService`.
 *
 * @remarks
 * Travels per call, in `ITestValueScope`, so the object service never holds the service that uses it.
 */
export interface ITestValueRenderer {
  /**
   * Derives a value for a type, as a structured value (T8a).
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @param example - the spec example of the property, taken first when valid for the type; `null`
   *   for none.
   * @returns the value, or `null` when the type cannot hold a finite value.
   */
  deriveValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example?: IPropertyModel['example'],
  ): TestValue | null;
}
