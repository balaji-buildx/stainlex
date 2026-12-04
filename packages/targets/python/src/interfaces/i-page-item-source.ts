import type { IPythonTypeScope } from './i-python-type-scope.js';
import type { IResourceMethodContext } from './i-resource-method-context.js';

/** Where a paginated method's item is typed: the method's context and its argument scope. */
export interface IPageItemSource {
  /** The written models, the casing and the `types/` package of the method's resource. */
  context: IResourceMethodContext;
  /** The argument scope, naming the method on a refusal. */
  scope: IPythonTypeScope;
}
