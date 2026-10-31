import type { ICustomCasingModel } from './i-custom-casing-model.js';

/**
 * How words are cased across the SDK: the default initialisms as `custom_casings` amends them, and
 * its per-term overrides (F7).
 *
 * @remarks
 * Type names reach the SDK model already cased with it; resource, method, option and parameter names
 * do not, so each target writer applies it in its own idiom.
 */
export interface ICasingModel {
  /**
   * The lower-case words written fully upper-case inside a PascalCase or camelCase name: the default
   * set in its documented order, without those `initialism: false` removes, then those
   * `initialism: true` adds, in config order.
   */
  initialisms: readonly string[];
  /** The per-term overrides, in config order. */
  overrides: readonly ICustomCasingModel[];
}
