import {
  ArrayFormat,
  type IMethodModel,
  isParameterRequiredInSignature,
  type ISdkModel,
  ParameterLocation,
  RequestEncoding,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { ITestValueContext } from '@stainlex/writer-kit';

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
 * Says why the TypeScript runtime cannot send an operation's request as the spec declares it,
 * worded to follow `is`: a multipart part it renames (`describeRenamedMultipartPart`), else, in the
 * test with only required params, a required form body it sends empty (`describeEmptyRequiredForm`).
 * `TestValueFindingService.findOperationSkip` checks it after the reasons every target shares.
 *
 * @param method - the method.
 * @param context - the SDK model, and whether the test sends the optional params.
 * @returns the reason, or `null` when the runtime sends the request as declared.
 */
export const describeRuntimeSkip = (
  method: IMethodModel,
  context: ITestValueContext,
): string | null =>
  describeRenamedMultipartPart(method, context.model) ??
  describeEmptyRequiredForm(method, context.includesOptional);
