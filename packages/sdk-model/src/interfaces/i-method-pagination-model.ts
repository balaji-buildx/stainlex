import type { TypeReference } from './i-type-reference.js';

/** How a paginated method pages (F13): the scheme it returns and the type of each item. */
export interface IMethodPaginationModel {
  /** The scheme's config `name`. */
  schemeName: string;
  /** The type of one item, from the method's response at the scheme's `items` field. */
  itemType: TypeReference;
  /**
   * Whether the method's resource declares a page alias for it, such as `ModelInfosPage`: the item
   * is a declared model and the alias name clashes with no other type (F13). A target names the
   * alias with its own naming service.
   */
  hasPageAlias: boolean;
}
