import type { ParameterLocation } from '@stainlex/sdk-model';

/**
 * The page params interface a paginated method's params type extends (F13), as the reference SDK's
 * `ModelListParams extends PageParams` does, and the fields it holds in the method's stead.
 */
export interface IPageParamsBase {
  /** The interface `src/pagination.ts` declares for the scheme, for example `CursorPageParams`. */
  typeName: string;
  /** Where the scheme sends its page params (`param_location`). */
  location: ParameterLocation;
  /** The wire names of the scheme's top-level request fields, which the interface declares. */
  wireNames: readonly string[];
}
