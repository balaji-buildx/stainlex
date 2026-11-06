import {
  type IMethodModel,
  type IModelTypeReference,
  type IParameterModel,
  isParamsField,
  ParameterLocation,
} from '@stainlex/sdk-model';

import { paramsArgumentByLocation } from './params-argument-names.constant.js';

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
 * Whether the params argument is destructured in the method: its fields travel in more than one
 * place, one of them builds the path or is a header (read as a local, then sent through `toString()`),
 * or one is renamed (`IParameterModel.name`), so it is sent under its wire name.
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
  fields.some(({ name, wireName }) => name !== wireName);

/**
 * Lists the params fields a destructured `params` argument binds to locals: each path field, each
 * header field, each query field beside a body, and each renamed field. The one rule both the local-name refusal and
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
    ({ location, name, wireName }) =>
      location === ParameterLocation.path ||
      location === ParameterLocation.header ||
      (hasBody && location === ParameterLocation.query) ||
      name !== wireName,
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
