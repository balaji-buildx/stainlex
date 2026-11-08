import {
  ArrayFormat,
  type IMethodModel,
  isJsonMediaType,
  isParameterRequiredInSignature,
  type ISdkModel,
  ParameterLocation,
  RequestEncoding,
  toMediaTypeEssence,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

/**
 * The response media types Prism 5.16.0 serves a generated body as: JSON, XML and `text/*`
 * (`prism-http-server` `dist/serialize.js`). Any other is served only when the body it generated is
 * a string; otherwise Prism answers 500, "Cannot find serializer".
 */
const servedMediaTypePattern = /^(?:application\/(?:[^/]+\+)?(?:json|xml)|text\/[^/]+)$/;

/**
 * Says why a multipart request no test can send as the mock reads it, worded to follow `is`: a
 * required body field that is an object, or an array outside `array_format: repeat`, is sent as
 * bracketed parts (`metadata[main_module]`, `files[]`; F15 contract 1, the Anthropic SDK's
 * encoding), and an empty object as none. Prism reads part names as written, so it never finds the
 * required name and answers 422. Whether Stainless honours an `encoding.contentType` of
 * `application/json` for such a part is UNCONFIRMED; the runtime does not (F15).
 *
 * @param method - the method.
 * @param model - the SDK model, for `multipartSettings.arrayFormat`.
 * @returns the reason, or `null` when every required part keeps its name.
 */
export const describeRenamedMultipartPart = (
  method: IMethodModel,
  model: ISdkModel,
): string | null => {
  if (method.requestEncoding !== RequestEncoding.multipart) {
    return null;
  }
  const isArrayRenamed = model.multipartSettings.arrayFormat !== ArrayFormat.repeat;
  const renamedKinds = [
    TypeReferenceKind.object,
    TypeReferenceKind.model,
    ...(isArrayRenamed ? [TypeReferenceKind.array] : []),
  ];
  const renamed = method.parameters.find(
    (parameter) =>
      parameter.location === ParameterLocation.body &&
      isParameterRequiredInSignature(parameter) &&
      renamedKinds.includes(parameter.type.kind),
  );
  return renamed === undefined
    ? null
    : `a multipart body whose required part ${renamed.wireName} is sent as bracketed parts, which the mock does not read as ${renamed.wireName}`;
};

/**
 * Says why no test of an operation gets a success response from the mock, worded to follow `is`:
 * its success body is of a media type Prism serves only as JSON, XML or text, and its schema is not
 * a string (`IMethodModel.isResponseSchemaString`), so Prism has no string to send and answers 500.
 *
 * @param method - the method.
 * @returns the reason, or `null` when the mock can serve the body.
 */
export const describeUnservedResponse = (method: IMethodModel): string | null => {
  const { responseMediaType } = method;
  if (responseMediaType === null || method.isResponseSchemaString) {
    return null;
  }
  const essence = toMediaTypeEssence(responseMediaType);
  return isJsonMediaType(essence) || servedMediaTypePattern.test(essence)
    ? null
    : `a ${essence} response with no string schema, which the mock cannot serialise`;
};
