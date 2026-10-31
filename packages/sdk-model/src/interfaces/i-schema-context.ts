import type { ICasingModel } from './i-casing-model.js';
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
  /**
   * The declared models' type names, keyed by the fingerprint of their object schema, so an inline
   * copy of a model's schema is that model (F7: moving a schema between `$ref` and inline never
   * renames it).
   *
   * @remarks
   * A lookup only, never iterated (P3). The first model in source order holds a shared fingerprint.
   */
  modelNamesByShape: ReadonlyMap<string, string>;
  /**
   * The JSON pointer of the declared model whose definition is being built, or `null` outside a
   * model definition: the schema there is the model itself, never a use of a model of its shape.
   */
  ownModelPointer: string | null;
  /** The SDK's casing, which every type name the walk infers is cased with (F7). */
  casing: ICasingModel;
}
