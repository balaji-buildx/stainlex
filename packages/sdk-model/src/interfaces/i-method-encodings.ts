import type { IMethodModel } from './i-method-model.js';

/**
 * What a method's media types decide: how its body travels, which multipart parts are JSON, what its
 * response is, and whether the body is required. Unconfirmed name.
 */
export type IMethodEncodings = Pick<
  IMethodModel,
  | 'requestEncoding'
  | 'jsonEncodedParts'
  | 'responseKind'
  | 'isRequestBodyRequired'
  | 'isResponseSchemaMaybeString'
>;
