import type { ICasingModel, IClientModel } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * What writing how a method's params reach the request depends on besides the method: the casing of
 * the locals, the scope the filled constants are written in, whether the caller must pass the
 * params argument, and the client whose options the request falls back to.
 */
export interface IRequestEntryContext {
  /** The SDK model's casing, for the local names of path and query fields. */
  casing: ICasingModel;
  /** A request scope, which writes the literal of each filled constant. */
  requestScope: ITypeScope;
  /** Whether the params argument is required, so it is never `null` or `undefined`. */
  isParamsRequired: boolean;
  /** The client model, whose options are sent as body properties or fill path parameters. */
  client: IClientModel;
  /**
   * How the method reaches the client: `this._client` in a resource class, `this` in the client
   * class itself.
   */
  clientReference: string;
}
