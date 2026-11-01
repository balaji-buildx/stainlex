/**
 * One per-language name override, from `x-stainless-naming` (F8, F7).
 */
export interface INamingOverrideModel {
  /** The language it applies to, `node` read as `typescript`. */
  target: string;
  /** The kind of name it replaces, for example `type_name` or `method_argument`. */
  category: string;
  /** The name to use. */
  name: string;
}
