import type { IPropertyModel } from './i-property-model.js';

/**
 * One field of a pagination scheme's `request` or `response` (F13): a property with what its
 * `x-stainless-pagination-property` block says beyond the purpose.
 *
 * @remarks
 * It extends the property model rather than restating it: the purpose is the property's own
 * `paginationPurpose`, the one field every reader of the extension fills, and `isRequired` is the
 * block's `required` (its effect is undocumented, so a writer only marks the field required:
 * UNCONFIRMED, D38). `specPointer` holds the field's config key path, since the fragment lives in
 * `stainless.yml`, not the spec.
 */
export interface IPaginationPropertyModel extends IPropertyModel {
  /**
   * The wire names from the response body (or the request's parameters) down to the field, ending
   * in its own `wireName`; from the item instead when {@link isItemField} is set.
   */
  path: readonly string[];
  /** Whether the field sits on each item, as `cursor_item_id` does, rather than on the page. */
  isItemField: boolean;
  /** The response header the value is read from (`from_header`), or `null` to read the body. */
  fromHeader: string | null;
  /** Whether the response body is itself the item array (`is_top_level_array`). */
  isTopLevelArray: boolean;
}
