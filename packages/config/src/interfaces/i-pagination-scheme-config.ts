import type { IJsonObject } from './i-json-value.js';

/**
 * One `pagination` scheme (F13): a named page shape that maps request and response fields to
 * purposes.
 *
 * @remarks
 * `request` and `response` are OpenAPI-style schema fragments by field name, each optionally tagged
 * with `x-stainless-pagination-property`. The SDK model reads and checks them, so they stay JSON
 * here.
 */
export interface IPaginationSchemeConfig {
  /** The name a method's `paginated` refers to; required in the list form. */
  readonly name?: string;
  /** The scheme's docstring. */
  readonly description?: string;
  /** One of the six page types. */
  readonly type?: string;
  /** The request parameters involved, by wire name. */
  readonly request?: IJsonObject;
  /** The response fields involved, by wire name. */
  readonly response?: IJsonObject;
  /** `query` (the default) or `body`: where the next-page parameters are sent. */
  readonly param_location?: string;
  /** Keeps fetching after an empty page while a next page can be formed. */
  readonly continue_on_empty_items?: boolean;
}
