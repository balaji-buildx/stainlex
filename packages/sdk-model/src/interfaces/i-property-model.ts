import type { IDeprecationModel } from './i-deprecation-model.js';
import type { ITerraformPropertyModel } from './i-terraform-property-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * One property of a model or of an inline object.
 */
export interface IPropertyModel {
  /** The property name exactly as it travels on the wire, for example `account_id`. */
  wireName: string;
  /**
   * The JSON pointer of its schema, which locates findings about it, for example
   * `/components/schemas/Account/properties/id`.
   */
  specPointer: string;
  /** The property's type. */
  type: TypeReference;
  /** Whether the schema lists the property under `required`. Independent of `type.isNullable`. */
  isRequired: boolean;
  /**
   * Whether the server sets it: `readOnly: true` on the property's own schema or on an inline `allOf`
   * entry beside it, never through a `$ref` (F19, `isRequestReadOnly`, ruling 2026-11-05). A request
   * type leaves such a property out; a declared model, typed for both sides, keeps it with this
   * marker, so a writer can leave it out of what a request sends.
   */
  isReadOnly: boolean;
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
  /**
   * Its purpose in a pagination scheme, from `x-stainless-pagination-property`, for example
   * `next_cursor_field`; `null` when it has none. Pagination itself is F13's (M1b).
   */
  paginationPurpose: string | null;
  /**
   * Its deprecation, from the schema's `deprecated` and `x-stainless-deprecation-message`, or `null`
   * when it is not deprecated. A property written as a `$ref` is not deprecated by the model it
   * names (F8).
   */
  deprecation: IDeprecationModel | null;
  /**
   * The targets it is excluded from, by its schema's `x-stainless-skip`, `x-stainless-model-skip` and
   * `x-stainless-model-only`, in the config reference's order with `node` read as `typescript`;
   * empty when it is written for every target. A writer omits it from its types and test values.
   */
  excludedTargets: readonly string[];
  /** What its Terraform extensions say, or `null` when it has none (D31: carried only). */
  terraform: ITerraformPropertyModel | null;
}
