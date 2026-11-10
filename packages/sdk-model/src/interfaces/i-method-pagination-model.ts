import type { TypeReference } from './i-type-reference.js';

/** How a paginated method pages (F13): the scheme it returns and the type of each item. */
export interface IMethodPaginationModel {
  /** The scheme's config `name`. */
  schemeName: string;
  /** The type of one item, from the method's response at the scheme's `items` field. */
  itemType: TypeReference;
  /**
   * The name of the item's type: a declared model's, or the method's inferred response name
   * (`SkillListResponse`) when the item is an inline object, which takes that name in place of a
   * list body (F7, F13). `null` for any other item.
   */
  itemName: string | null;
  /**
   * Whether the method's resource declares a page alias for it, such as `ModelInfosPage`: the item
   * has a name and the alias name clashes with no other type (F13). A target names the alias with
   * its own naming service.
   */
  hasPageAlias: boolean;
}
