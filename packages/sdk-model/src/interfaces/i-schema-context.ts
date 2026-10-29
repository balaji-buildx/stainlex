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
}
