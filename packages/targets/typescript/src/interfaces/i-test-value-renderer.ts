import type { TypeReference } from '@stainlex/sdk-model';

import type { ITestValueContext } from './i-test-value-context.js';

/**
 * Gives a value to any type: the entry point `TestValueObjectService` recurses through for each
 * property it fills, implemented by `TestValueService`.
 *
 * @remarks
 * Travels per call, in `ITestValueScope`, so the object service never holds the service that uses it.
 */
export interface ITestValueRenderer {
  /**
   * Derives a value for a type.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value.
   */
  renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null;
}
