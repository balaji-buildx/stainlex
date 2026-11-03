import type { ICasingModel } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * What writing how a method's params reach the request depends on besides the method: the casing of
 * the locals, the scope the filled constants are written in, and whether the caller must pass the
 * params argument.
 */
export interface IRequestEntryContext {
  /** The SDK model's casing, for the local names of path and query fields. */
  casing: ICasingModel;
  /** A request scope, which writes the literal of each filled constant. */
  requestScope: ITypeScope;
  /** Whether the params argument is required, so it is never `null` or `undefined`. */
  isParamsRequired: boolean;
}
