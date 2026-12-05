import type { IGoMethodResponse } from './i-go-method-response.js';

/**
 * A v1 method's own response struct (`V1InlineObjectService.toMethodResponse`, task 636 B3-v1): the
 * object it answers with that no config model declares, its name, and the declared model its `allOf`
 * composes, which the struct embeds last (O:agency.go:49-53@f279718).
 */
export interface IGoV1MethodResponse extends IGoMethodResponse {
  /** The composed model's Go type as the file spells it (`shared.ResponseWrapper`), or `null`. */
  embeddedTypeName: string | null;
}
