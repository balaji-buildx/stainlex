import {
  ArrayFormat,
  type IMethodModel,
  isParameterRequiredInSignature,
  type ISdkModel,
  ParameterLocation,
  RequestEncoding,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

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
