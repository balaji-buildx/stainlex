import {
  type IMethodModel,
  isJsonMediaType,
  jsonMediaType,
  toMediaTypeEssence,
} from '@stainlex/sdk-model';

/** The `Accept` a method sends when it ignores its JSON response body: any media type. */
const anyMediaType = '*/*';

/**
 * A media type's essence as HTTP writes one: a `type/subtype` pair of tokens (RFC 9110 §8.3.1 and
 * §5.6.2). A spec `content` key that is not one, such as Cloudflare's `string`, cannot be sent.
 */
const mediaTypeEssencePattern = /^[!#$%&'*+.^_`|~0-9a-z-]+\/[!#$%&'*+.^_`|~0-9a-z-]+$/;

/**
 * Whether a method resolves to nothing although its success response is JSON: the SDK model gives a
 * schemaless JSON `DELETE` no type (erratum 40-R2), and leaves no other JSON response untyped.
 *
 * @param method - the method.
 * @returns `true` when the method is written `APIPromise<void>` and sends an `Accept` of any media
 *   type.
 */
export const isJsonResponseIgnored = (method: IMethodModel): boolean =>
  method.responseType === null &&
  method.responseMediaType !== null &&
  isJsonMediaType(method.responseMediaType);

/**
 * Resolves the `Accept` a method sends in place of the runtime's default `application/json`.
 *
 * @param method - the method.
 * @returns any media type when the method ignores its JSON response (erratum 40-R2); the success
 *   response's media type, as the spec writes it, when its essence is not `application/json` (T12);
 *   any media type when the spec's `content` key is not a media type at all (task 138); `null` when
 *   the runtime's default is sent.
 * @remarks
 * A mock that serves only `application/scim+json` refuses `Accept: application/json` with 406 (N1
 * in the test-values diagnosis: Prism's "Unable to find content for application/json"), so the
 * method asks for the type the operation produces. Stainless's own `Accept` for such a method is
 * UNCONFIRMED: this is stainlex's rule.
 *
 * A key that is not `type/subtype` would be sent as an invalid `Accept`: Prism 5.16.0 throws on it
 * (`content-type` `parse`, "invalid media type") and its process exits, failing every test after it
 * (task 138, three Cloudflare operations whose success `content` key is `string`). Any media type is
 * asked for instead, which Prism answers with the operation's content.
 */
export const resolveAcceptMediaType = (method: IMethodModel): string | null => {
  const { responseMediaType } = method;
  if (isJsonResponseIgnored(method)) {
    return anyMediaType;
  }
  if (responseMediaType === null) {
    return null;
  }
  const essence = toMediaTypeEssence(responseMediaType);
  if (!mediaTypeEssencePattern.test(essence)) {
    return anyMediaType;
  }
  return essence === jsonMediaType ? null : responseMediaType;
};
