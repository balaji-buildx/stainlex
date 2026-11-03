import type { PaginationKind } from '../enums/pagination-kind.enum.js';
import type { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { IPaginationPropertyModel } from './i-pagination-property-model.js';

/**
 * One configured pagination scheme (F13): a named page shape whose fields say how the SDK fetches
 * the next page. A target writer writes one page class per scheme.
 */
export interface IPaginationSchemeModel {
  /** The config `name`, snake_case, which a method's `paginated` names. A writer cases it. */
  name: string;
  /** The page type. */
  kind: PaginationKind;
  /** The scheme's docstring, or `null`. */
  description: string | null;
  /** Where the next-page parameters are sent: `query` (the default) or `body`. */
  paramLocation: ParameterLocation;
  /** `continue_on_empty_items`: an empty page does not stop paging while a next page can be formed. */
  continuesOnEmptyItems: boolean;
  /**
   * The `request` fields, top level first, each nested field after its parent, in config order.
   */
  requestProperties: readonly IPaginationPropertyModel[];
  /**
   * The `response` fields in the same order; a field of the items' item type follows the items.
   */
  responseProperties: readonly IPaginationPropertyModel[];
}
