import type { IExtensionSite } from './i-extension-site.js';

/**
 * What one walk over a spec's objects has found so far.
 */
export interface IExtensionWalk {
  /** Every catalogued or `x-stainless-*` key found, in document order. */
  sites: IExtensionSite[];
  /** The `$ref` of every schema a request body's media type points at, such as `#/components/schemas/Create`. */
  requestBodyReferences: Set<string>;
}
