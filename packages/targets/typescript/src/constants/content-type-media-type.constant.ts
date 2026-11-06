import { type IMethodModel, jsonMediaType, toMediaTypeEssence } from '@stainlex/sdk-model';

/**
 * Resolves the `Content-Type` a method sends in place of the runtime's default
 * `application/json`.
 *
 * @param method - the method.
 * @returns the request body's media type, as the spec writes it, when its essence is not
 *   `application/json` (`application/merge-patch+json`); `null` when the runtime's default is sent
 *   or the method sends no body.
 * @remarks
 * A server that accepts only `application/merge-patch+json` refuses the runtime's
 * `application/json` with 415, so the method names the type the operation consumes. Stainless's own
 * `Content-Type` for such a method is UNCONFIRMED: this is stainlex's rule (ruling M2-Q46, D79).
 */
export const resolveContentTypeMediaType = (method: IMethodModel): string | null => {
  const { requestMediaType } = method;
  return requestMediaType !== null && toMediaTypeEssence(requestMediaType) !== jsonMediaType
    ? requestMediaType
    : null;
};
