import type { ISpecContext } from './i-spec-context.js';

/**
 * The resolved inputs that turning a spec schema into a type reference needs.
 */
export interface ISchemaContext extends ISpecContext {
  /**
   * The declared models' type names, keyed by canonical reference (`#/components/schemas/Account`).
   *
   * @remarks
   * A lookup only, never iterated, so its insertion order cannot reach the output (P3).
   */
  modelNamesByReference: ReadonlyMap<string, string>;
  /**
   * Whether a union variant's `title` names it before its ref name: edition `2026-02-23`'s
   * `unionVariantNameFromTitle` switch, after `prefer_title_over_refnames` (F3, F7).
   */
  isVariantTitleFirst: boolean;
}
