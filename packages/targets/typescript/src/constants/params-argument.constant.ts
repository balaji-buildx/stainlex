import {
  type IMethodModel,
  type IModelTypeReference,
  type IParameterModel,
  isParamsField,
  jsonMediaType,
  ParameterLocation,
  toMediaTypeEssence,
} from '@stainlex/sdk-model';

import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { mixedParamsArgument, paramsArgumentByLocation } from './params-argument-names.constant.js';
import { typescriptTarget } from './typescript-target.constant.js';

/**
 * Lists where a params object's fields travel: the places of its params fields (`isParamsField`),
 * and the body when it composes models. The one place every writer rule about the params argument
 * reads them from.
 *
 * @param parameters - the method's parameters; positional ones are not params fields.
 * @param composedModels - the models the body composes, `IMethodModel.paramsComposedModels`.
 * @returns each location once, in first-seen order; empty when there is no params object.
 */
export const listParamsLocations = (
  parameters: readonly IParameterModel[],
  composedModels: readonly IModelTypeReference[],
): ParameterLocation[] => [
  ...new Set([
    ...parameters.filter(isParamsField).map(({ location }) => location),
    ...(composedModels.length > 0 ? [ParameterLocation.body] : []),
  ]),
];

/**
 * Whether a parameter is a query parameter written with `content: application/json`, which OpenAPI
 * sends as one JSON string (ruling M2-Q46, D79). It is read as a local, then sent
 * `JSON.stringify`d, so a params argument holding one is destructured.
 *
 * @param parameter - the parameter.
 * @returns `true` for a JSON-content query parameter.
 */
export const isJsonContentQuery = ({ location, contentMediaType }: IParameterModel): boolean =>
  location === ParameterLocation.query &&
  contentMediaType !== null &&
  toMediaTypeEssence(contentMediaType) === jsonMediaType;

/**
 * Whether the params argument is destructured in the method: its fields travel in more than one
 * place, one of them builds the path or is a header (read as a local, then sent through `toString()`),
 * or one is renamed (`IParameterModel.name`), so it is sent under its wire name, or one is a
 * JSON-content query parameter (`isJsonContentQuery`).
 *
 * @param locations - `listParamsLocations`.
 * @param fields - the params fields (`isParamsField`).
 * @returns `true` for a destructured `params` argument; `false` for `body` or `query`.
 */
export const isParamsDestructured = (
  locations: readonly ParameterLocation[],
  fields: readonly IParameterModel[],
): boolean =>
  locations.length > 1 ||
  locations.includes(ParameterLocation.path) ||
  locations.includes(ParameterLocation.header) ||
  fields.some((field) => field.name !== field.wireName || isJsonContentQuery(field));

/**
 * Lists the params fields a destructured `params` argument binds to locals: each path field, each
 * header field, each query field beside a body, each JSON-content query field, and each renamed
 * field. The one rule both the local-name refusal and
 * the request writer read, so the locals the refusal checks are the locals the method declares.
 *
 * @param method - the method.
 * @returns the bound fields, in SDK model order; none when the argument is not destructured.
 */
export const listBoundFields = (method: IMethodModel): IParameterModel[] => {
  const fields = method.parameters.filter(isParamsField);
  const locations = listParamsLocations(method.parameters, method.paramsComposedModels);
  if (!isParamsDestructured(locations, fields)) {
    return [];
  }
  const hasBody = locations.includes(ParameterLocation.body);
  return fields.filter(
    (field) =>
      field.location === ParameterLocation.path ||
      field.location === ParameterLocation.header ||
      (hasBody && field.location === ParameterLocation.query) ||
      field.name !== field.wireName ||
      isJsonContentQuery(field),
  );
};

/**
 * Whether the writer can place a parameter sent in a location: a path parameter builds the path, a
 * header is sent through `buildHeaders`, and the others have a params argument name
 * (`paramsArgumentByLocation`). A cookie is not written yet (F19, phase 2).
 *
 * @param location - where the parameter travels.
 * @returns `true` for a location the writer places.
 */
export const isParamsLocationWritten = (location: ParameterLocation): boolean =>
  location === ParameterLocation.path ||
  location === ParameterLocation.header ||
  paramsArgumentByLocation.has(location);

/**
 * Names a method's params argument, or returns `null` when there is none: `body` or `query` when
 * every field travels there, else `params`, which the request destructures (a header field always
 * is).
 *
 * @param subject - the method, for the error message.
 * @param method - the method.
 * @returns the argument's name.
 * @throws UnwritableSdkModelException for params sent where no argument places them, which
 *   `MethodShapeService.listMethodShapes` lists first.
 */
export const resolveParamsArgument = (subject: string, method: IMethodModel): string | null => {
  const locations = listParamsLocations(method.parameters, method.paramsComposedModels);
  const [location] = locations;
  if (location === undefined) {
    return null;
  }
  const unplaced = locations.filter((candidate) => !isParamsLocationWritten(candidate));
  const fields = method.parameters.filter(isParamsField);
  const argument = isParamsDestructured(locations, fields)
    ? mixedParamsArgument
    : paramsArgumentByLocation.get(location);
  if (unplaced.length > 0 || argument === undefined) {
    throw new UnwritableSdkModelException(
      typescriptTarget,
      subject,
      `params sent in ${locations.join(' and ')}`,
    );
  }
  return argument;
};

/**
 * Writes a method's params argument. It defaults to `{}` when the caller need not pass it.
 *
 * @param subject - the method, for the error message.
 * @param paramsTypeName - the params type's name: the method's, or a dual-mode method's split base,
 *   the union of its streaming and non-streaming params (F14).
 * @param paramsArgument - the argument's name.
 * @param isParamsRequired - whether the caller must pass it: one of its fields is required or
 *   soft-required, or the method is dual-mode, whose streaming params require the discriminator.
 * @returns the argument as TypeScript.
 * @throws UnwritableSdkModelException as a narrowing guard only: a method with params always has a
 *   params type name (`MethodTypeNamingService.claimParamsTypeName`), so no finding lists it.
 */
export const renderParamsArgument = (
  subject: string,
  paramsTypeName: string | null,
  paramsArgument: string,
  isParamsRequired: boolean,
): string => {
  if (paramsTypeName === null) {
    throw new UnwritableSdkModelException(
      typescriptTarget,
      subject,
      'non-positional parameters without a params type name',
    );
  }
  return isParamsRequired
    ? `${paramsArgument}: ${paramsTypeName}`
    : `${paramsArgument}: ${paramsTypeName} | null | undefined = {}`;
};

/**
 * Writes the value of one request option: the object the caller's fields are in, alone or spread
 * into an object with the entries the SDK adds.
 *
 * @param base - the expression of the object the caller's fields are in, or `null` when none is.
 * @param extras - the `key: value` entries the SDK adds.
 * @returns the value, or `null` when there is neither a base nor an extra.
 */
export const renderPlaceValue = (base: string | null, extras: readonly string[]): string | null =>
  extras.length === 0
    ? base
    : `{ ${[...(base === null ? [] : [`...${base}`]), ...extras].join(', ')} }`;

/**
 * Writes one request option: the object a place's fields are in, with the entries the SDK adds
 * (`renderPlaceValue`).
 *
 * @param place - the option's name, `query` or `body`.
 * @param base - the expression of the object the caller's fields are in, or `null` when none is.
 * @param extras - the `key: value` entries the SDK adds.
 * @returns the option, or none when there is neither a base nor an extra.
 */
export const renderPlaceEntry = (
  place: string,
  base: string | null,
  extras: readonly string[],
): string[] => {
  const value = renderPlaceValue(base, extras);
  return value === null ? [] : [value === place ? place : `${place}: ${value}`];
};
