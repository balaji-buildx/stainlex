import type { JsonValue } from '@stainlex/config';

import type { ICodeSnippetModel } from './i-code-snippet-model.js';

/**
 * One custom example of a method, from `x-stainless-examples` (F8, F45).
 *
 * @remarks
 * Carried at model level only (D31): the docs site that shows it is not built yet.
 */
export interface IMethodExampleModel {
  /** The example's title, or `null` when it has none. */
  title: string | null;
  /** The request, written once per language, in the order the spec lists them. */
  requests: readonly ICodeSnippetModel[];
  /** The response it shows, or `null` when it shows none. */
  response: JsonValue | null;
}
