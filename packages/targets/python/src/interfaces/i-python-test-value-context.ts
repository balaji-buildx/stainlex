import type { IModelDefinition } from '@stainlex/sdk-model';

import type { IPythonDiscriminatorValue } from './i-python-discriminator-value.js';

/**
 * What deriving one generated test's value depends on (`PythonTestValueService`, F35).
 */
export interface IPythonTestValueContext {
  /** Every declared model the Python writer writes, by name, so a reference finds its properties. */
  modelsByName: ReadonlyMap<string, IModelDefinition>;
  /** Whether the optional properties are filled too, as `test_method_<m>_with_all_params` does. */
  isAllParams: boolean;
  /** The models whose value is being derived, outermost first, which cuts a model that holds itself. */
  enteredModels: readonly string[];
  /**
   * Where a value is recorded that needs a rule the Python writer does not derive yet (ON-67): a
   * `pattern`, the `byte` format, `oneOf` exclusivity, an object example or one the schema refuses,
   * a value cut by recursion, object constraints, a property with no value. Each entry names the rule; a method with any is left untested and reported.
   */
  refusals: string[];
  /**
   * The discriminator the object being filled must carry, as a discriminated union's chosen variant
   * (`toDiscriminator` in the TypeScript writer, `test-value-variant.service.ts:76-84`); `null` for
   * any other object. It applies to that object's own properties only.
   */
  discriminator: IPythonDiscriminatorValue | null;
}
