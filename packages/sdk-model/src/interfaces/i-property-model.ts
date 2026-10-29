import type { TypeReference } from './i-type-reference.js';

/**
 * One property of a model or of an inline object.
 */
export interface IPropertyModel {
  /** The property name exactly as it travels on the wire, for example `account_id`. */
  wireName: string;
  /** The property's type. */
  type: TypeReference;
  /** Whether the schema lists the property under `required`. Independent of `type.isNullable`. */
  isRequired: boolean;
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
}
