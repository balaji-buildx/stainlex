import { type IMethodModel, isJsonMediaType } from '@stainlex/sdk-model';

/**
 * The header option a method writes when it ignores its JSON response body: an `Accept` of any
 * media type, merged under the caller's own headers with `buildHeaders` (erratum 40-R2, evidence CF
 * in `typescript-output-observed.md`: two DELETEs checked against a nearby spec; the `buildHeaders`
 * form is AN's, which sends `Accept: 'application/binary'` the same way).
 */
export const anyMediaHeaders = "headers: buildHeaders([{ Accept: '*/*' }, options?.headers])";

/**
 * Whether a method resolves to nothing although its success response is JSON: the SDK model gives a
 * schemaless JSON `DELETE` no type (erratum 40-R2), and leaves no other JSON response untyped.
 *
 * @param method - the method.
 * @returns `true` when the method is written `APIPromise<void>` and sends {@link anyMediaHeaders}.
 */
export const isJsonResponseIgnored = (method: IMethodModel): boolean =>
  method.responseType === null &&
  method.responseMediaType !== null &&
  isJsonMediaType(method.responseMediaType);
