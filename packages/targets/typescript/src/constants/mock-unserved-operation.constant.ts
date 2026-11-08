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
 * Says why a multipart request no test can send as the spec declares it, worded to follow `is`: a
 * required body field that is an object, or an array outside `array_format: repeat`, is sent by the
 * runtime as bracketed parts (`metadata[main_module]`, `files[]`; F15 contract 1, the Anthropic
 * SDK's encoding), and an empty object as none. The runtime ignores the part's
 * `encoding.contentType` (an `application/json` part is never sent whole), so a server reading the
 * part by its name, as Prism does with 422, never finds it. This is a runtime gap, tracked in
 * pending work (F15, phase 2); whether Stainless JSON-encodes such a part is UNCONFIRMED.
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
    : `a multipart body whose required part ${renamed.wireName} the runtime sends as bracketed parts, ignoring its encoding.contentType, so it never arrives as ${renamed.wireName} (whether Stainless JSON-encodes such a part is UNCONFIRMED)`;
};

/**
 * Says why the test with only required params cannot pass, worded to follow `is`: a required
 * form-urlencoded body with no required field is sent empty, which Prism reads as no body and
 * refuses with 422, "Body parameter is required". The test with optional params sends its fields and
 * runs. The form encoding is the reference SDK's (`stringifyQuery`, F15).
 *
 * @param method - the method.
 * @param includesOptional - whether the test sends the optional params.
 * @returns the reason, or `null` when the body is sent with a field or need not be sent.
 */
export const describeEmptyRequiredForm = (
  method: IMethodModel,
  includesOptional: boolean,
): string | null => {
  const isEmptyForm =
    !includesOptional &&
    method.requestEncoding === RequestEncoding.formUrlEncoded &&
    method.isRequestBodyRequired &&
    !method.parameters.some(
      (parameter) =>
        parameter.location === ParameterLocation.body && isParameterRequiredInSignature(parameter),
    );
  return isEmptyForm
    ? 'a required form body with no required field, which the test sends empty and the mock reads as missing'
    : null;
};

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
