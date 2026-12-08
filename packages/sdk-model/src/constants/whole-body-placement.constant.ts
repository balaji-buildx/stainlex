import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { RequestEncoding } from '../enums/request-encoding.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IMethodStreamingModel } from '../interfaces/i-method-streaming-model.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import { isParameterRequiredInSignature, isParamsField } from './parameter-presence.constant.js';

/**
 * Places a JSON body sent whole: it moves from its positional argument into the params object, as
 * the last params field, when the params object already holds a path or header field. That is the
 * form Cloudflare's SDK writes (CF-M2c 1, `typescript-output-observed.md`, read at
 * `cloudflare-typescript@6dbe1fc4`: `ExcludeUpdateParams` in
 * `zero-trust/devices/policies/custom/excludes.ts` holds `account_id`, then `body`).
 *
 * @remarks
 * Every rule that reads `isPositionalArgument` or `isParamsField` (the TypeScript signature, the
 * params type, the generated tests, the README example and the conformance driver) then sees the
 * body as a params field, so they cannot disagree.
 *
 * Not moved, each UNCONFIRMED because no Stainless SDK was read writing it:
 * - a body beside query fields only, which stays the argument before them (ruling T40-c);
 * - a body that `positional_params` names, which the config asks to keep positional;
 * - a binary, `text/*`, multipart or form-urlencoded body, whose positional form the upload and
 *   form writers read (F15).
 * A header field beside the body moves it as a path field does (UNCONFIRMED: CF-M2c 1 shows a path
 * field only); both are fields the TypeScript writer destructures from `params`.
 *
 * @param parameters - the method's parameters, positional ones first (`applyPositionalNames`).
 * @param bodyParameterName - the name of the body sent whole, or `null` when the body has fields or
 *   there is none.
 * @param encoding - how the request body is encoded, or `null` when there is none.
 * @param listedNames - the method's `positional_params`, or `undefined` when it lists none.
 * @returns the parameters, the body last and no longer positional when it moves; else as given.
 */
export const placeWholeBody = (
  parameters: readonly IParameterModel[],
  bodyParameterName: string | null,
  encoding: RequestEncoding | null,
  listedNames: readonly string[] | undefined,
): IParameterModel[] => {
  const wholeBody = parameters.find(
    ({ isPositional, location, wireName }) =>
      isPositional && location === ParameterLocation.body && wireName === bodyParameterName,
  );
  const hasDestructuredField = parameters.some(
    (parameter) =>
      isParamsField(parameter) &&
      (parameter.location === ParameterLocation.path ||
        parameter.location === ParameterLocation.header),
  );
  const isMoved =
    wholeBody !== undefined &&
    encoding === RequestEncoding.json &&
    hasDestructuredField &&
    !(listedNames ?? []).includes(wholeBody.wireName);
  if (!isMoved) {
    return [...parameters];
  }
  return [
    ...parameters.filter((parameter) => parameter !== wholeBody),
    { ...wholeBody, isPositional: false },
  ];
};

/**
 * Finds the params field that holds a body sent whole, which `placeWholeBody` moved into the params
 * object.
 *
 * @param parameters - the method's parameters.
 * @param bodyParameterName - the name of the body sent whole, or `null`.
 * @returns the field, or `undefined` when the body is not a params field.
 */
const findWholeBodyField = (
  parameters: readonly IParameterModel[],
  bodyParameterName: string | null,
): IParameterModel | undefined =>
  parameters.find(
    (parameter) =>
      isParamsField(parameter) &&
      parameter.location === ParameterLocation.body &&
      parameter.wireName === bodyParameterName,
  );

/**
 * Whether a variant of a spread body is a plain object: inline, with no composed model, no part no
 * object can merge, no extra keys, and no field named like one of the other params fields.
 */
const isPlainVariant = (type: TypeReference, otherNames: ReadonlySet<string>): boolean =>
  type.kind === TypeReferenceKind.object &&
  type.composedModels.length === 0 &&
  type.unmergedTypes.length === 0 &&
  type.additionalProperties === null &&
  type.properties.every(({ wireName }) => !otherNames.has(wireName));

/**
 * Whether a body sent whole from the params object spreads into its variants' fields, as
 * Cloudflare's SDK writes `ApplicationCreateParams` (CF-M2c 2, read at
 * `cloudflare-typescript@6dbe1fc4`, `zero-trust/access/applications/applications.ts`): the params
 * object is one of the variants, each holding its own fields beside the other params fields. The
 * one rule the TypeScript writer, the README example check and the README call read
 * (`IMethodModel.isBodySpread`).
 *
 * @remarks
 * Spread only when every clause holds, else the body stays the one field `body`:
 * - the body is an `anyOf` (CF-M2c 2). A `oneOf` is not spread: CF-M2c 3's `oneOf` body was
 *   written flat from an older spec, so no spread `oneOf` was observed (UNCONFIRMED);
 * - the method has no streaming `param_discriminator`, whose split params a spread would break;
 * - the body field is required and its union is not nullable;
 * - every other params field travels in the path or a header, as CF-M2c 2's `account_id` does;
 * - every variant is a plain object (`isPlainVariant`).
 *
 * @param parameters - the method's parameters, after `placeWholeBody`.
 * @param bodyParameterName - the name of the body sent whole, or `null`.
 * @param streaming - how the method streams, whose `param_discriminator` splits its params, or
 *   `null` when it does not stream.
 * @returns `true` when the body spreads.
 */
export const isWholeBodySpread = (
  parameters: readonly IParameterModel[],
  bodyParameterName: string | null,
  streaming: Pick<IMethodStreamingModel, 'paramDiscriminator'> | null,
): boolean => {
  const wholeBody = findWholeBodyField(parameters, bodyParameterName);
  const isDualMode = (streaming?.paramDiscriminator ?? null) !== null;
  if (wholeBody?.type.kind !== TypeReferenceKind.union || isDualMode) {
    return false;
  }
  const others = parameters.filter(
    (parameter) => isParamsField(parameter) && parameter !== wholeBody,
  );
  return isParameterRequiredInSignature(wholeBody) && isSpreadableUnion(wholeBody.type, others);
};

/**
 * Whether a body union can spread beside the other params fields: an `anyOf` that is not nullable,
 * beside path or header fields only, whose every variant is a plain object (`isPlainVariant`).
 */
const isSpreadableUnion = (
  union: IUnionTypeReference,
  others: readonly IParameterModel[],
): boolean => {
  const otherNames = new Set(others.map(({ name }) => name));
  return (
    !union.isExclusive &&
    !union.isNullable &&
    others.every(
      ({ location }) =>
        location === ParameterLocation.path || location === ParameterLocation.header,
    ) &&
    union.variants.every((variant) => isPlainVariant(variant.type, otherNames))
  );
};

/**
 * Lists the fields a spread body's variants hold (`IMethodModel.isBodySpread`): each variant
 * field's wire name once, in variant order. A README example of a spread method passes these
 * instead of the body field.
 *
 * @param method - the method.
 * @returns the names; none when the body does not spread.
 */
export const listSpreadBodyFieldNames = (method: IMethodModel): string[] => [
  ...new Set(listSpreadBodyFields(method).map(({ wireName }) => wireName)),
];

/**
 * Lists the fields a spread body's variants hold (`IMethodModel.isBodySpread`), every variant's own,
 * in variant order: a field two variants share is listed for each, with its type there.
 *
 * @param method - the method.
 * @returns the fields; none when the body does not spread.
 */
export const listSpreadBodyFields = (method: IMethodModel): IPropertyModel[] => {
  const wholeBody = findWholeBodyField(method.parameters, method.bodyParameterName);
  if (!method.isBodySpread || wholeBody?.type.kind !== TypeReferenceKind.union) {
    return [];
  }
  return wholeBody.type.variants.flatMap(({ type }) =>
    type.kind === TypeReferenceKind.object ? [...type.properties] : [],
  );
};

/**
 * Whether a parameter is the body field of a method whose body spreads into its variants
 * (`IMethodModel.isBodySpread`): the params type has no key for it, so a README example passes its
 * variants' fields (`listSpreadBodyFieldNames`) instead.
 *
 * @param method - the method.
 * @param parameter - one of its parameters.
 * @returns `true` for the spread body's field.
 */
export const isSpreadBody = (method: IMethodModel, parameter: IParameterModel): boolean =>
  method.isBodySpread &&
  parameter === findWholeBodyField(method.parameters, method.bodyParameterName);

/**
 * Finds the positional parameter holding a body sent whole that is an empty object
 * (`x-stainless-empty-object`, or closed by `additionalProperties: false`); moved out of
 * `MethodBindingService` in task 639, unchanged.
 *
 * @param parameters - a method's parameters.
 * @returns the parameter, or `undefined` when there is none.
 */
export const findEmptyWholeBody = (
  parameters: readonly IParameterModel[],
): IParameterModel | undefined =>
  parameters.find(
    ({ isPositional, location, type }) =>
      isPositional &&
      location === ParameterLocation.body &&
      type.kind === TypeReferenceKind.object &&
      type.isEmptyObject,
  );
