import type { IExtensionSite } from './i-extension-site.js';

/**
 * What one walk over a spec's objects has found so far.
 */
export interface IExtensionWalk {
  /** Every catalogued or `x-stainless-*` key found, in document order. */
  sites: IExtensionSite[];
  /** The `$ref` of every schema a request body's media type points at, such as `#/components/schemas/Create`. */
  requestBodyReferences: Set<string>;
  /**
   * Every `$ref` a parameter's schema is written as: the component schema it names holds the
   * pagination-property placement too, as the parameter's own schema does.
   */
  parameterSchemaReferences: Set<string>;
  /**
   * The pointer of each operation's success response (its first `2xx` or `2XX` status), and of the
   * `components.responses` entry it `$ref`s: the responses whose media types the SDK model reads.
   */
  successResponsePointers: Set<string>;
  /**
   * The pointer of every schema a valid `x-stainless-override-schema` replaces (F8): an extension
   * at or beneath one, outside its override, is never read by generation. A lookup only.
   */
  overriddenPointers: Set<string>;
}
