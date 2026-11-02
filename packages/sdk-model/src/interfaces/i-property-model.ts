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
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
  /**
   * Its purpose in a pagination scheme, from `x-stainless-pagination-property`, for example
   * `next_cursor_field`; `null` when it has none. Pagination itself is F13's (M1b).
   */
  paginationPurpose: string | null;
  /** What its Terraform extensions say, or `null` when it has none (D31: carried only). */
  terraform: ITerraformPropertyModel | null;
}
