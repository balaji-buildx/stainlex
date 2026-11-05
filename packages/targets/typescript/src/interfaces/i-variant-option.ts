import type { ITestValueScope } from './i-test-value-scope.js';
import type { TestValue } from './i-test-value.js';

/**
 * One way a test value can fill a union: a variant's value, or an object with one variant of a union
 * it composes merged in (`TestValueVariantService.chooseValue`).
 */
export interface IVariantOption {
  /**
   * Derives the option's value, recording what it cannot give against the scope's findings.
   *
   * @param scope - the context to derive in, whose findings may be a scratch collector.
   * @returns the value, or `null` when the option has none.
   */
  derive(scope: ITestValueScope): TestValue | null;
}
