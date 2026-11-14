import type { ITestValueContext } from './i-test-value-context.js';
import type { ITestValueRenderer } from './i-test-value-renderer.js';

/**
 * A test value's context plus the writer that gives each property its value.
 *
 * @remarks
 * Passed per call, so `TestValueObjectService` does not depend on the `TestValueDeriverService`
 * that uses it, as TypeScript's `IComposedConflictScope` carries `ITypeRenderer` into
 * `ComposedTypeService`. The name is provisional, to be confirmed with the user.
 */
export interface ITestValueScope extends ITestValueContext {
  /** Gives a value to a property's type: `TestValueDeriverService`. */
  renderer: ITestValueRenderer;
}
