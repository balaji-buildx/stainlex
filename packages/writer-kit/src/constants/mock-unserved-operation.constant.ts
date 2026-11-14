import {
  type IMethodModel,
  isJsonMediaType,
  ResponseKind,
  toMediaTypeEssence,
} from '@stainlex/sdk-model';

/**
 * The response media types Prism 5.16.0 serves a generated body as: JSON, XML and `text/*`
 * (`prism-http-server` `dist/serialize.js`). Any other is served only when the body it generated is
 * a string; otherwise Prism answers 500, "Cannot find serializer".
 */
const servedMediaTypePattern = /^(?:application\/(?:[^/]+\+)?(?:json|xml)|text\/[^/]+)$/;

/**
 * Whether a method's success response is read as a stream, an event stream or JSON Lines (F14),
 * which the mock server has no serializer for.
 *
 * @param method - the method.
 * @returns `true` for an `sse` or `jsonl` response kind.
 */
export const isStreamRead = ({ responseKind }: IMethodModel): boolean =>
  responseKind === ResponseKind.sse || responseKind === ResponseKind.jsonl;

/**
 * Says why no test of an operation gets a success response from the mock, worded to follow `is`:
 * its success body is of a media type Prism serves only as JSON, XML or text, and its schema is not
 * a string (`IMethodModel.isResponseSchemaMaybeString`), so Prism has no string to send and answers 500.
 *
 * @param method - the method.
 * @returns the reason, or `null` when the mock can serve the body.
 */
export const describeUnservedResponse = (method: IMethodModel): string | null => {
  const { responseMediaType } = method;
  if (responseMediaType === null || method.isResponseSchemaMaybeString) {
    return null;
  }
  const essence = toMediaTypeEssence(responseMediaType);
  return isJsonMediaType(essence) || servedMediaTypePattern.test(essence)
    ? null
    : `a ${essence} response with no string schema, which the mock cannot serialise`;
};
