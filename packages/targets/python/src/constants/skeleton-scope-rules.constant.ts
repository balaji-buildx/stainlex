import {
  CredentialRole,
  HttpMethod,
  type IClientOptionModel,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IResourceModel,
  ParameterLocation,
  PrimitiveKind,
  ResponseKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import { isWritablePythonName } from './python-identifier.constant.js';
import { pythonTarget } from './python-target.constant.js';
import { findScalarAnnotation } from './written-primitives.constant.js';

/**
 * What the skeleton refuses about a client option: it writes only a required string credential of
 * a security scheme, read from the argument or else its environment variable.
 */
export const optionScopeRules: ReadonlyArray<IScopeRule<IClientOptionModel>> = [
  { reason: 'not a string', isRefused: (option) => option.type !== PrimitiveKind.string },
  { reason: 'not a credential', isRefused: (option) => option.securitySchemeName === null },
  {
    reason: 'a credential other than a token',
    isRefused: (option) =>
      option.credentialRole !== null && option.credentialRole !== CredentialRole.value,
  },
  { reason: 'optional', isRefused: (option) => !option.isRequired },
  { reason: 'a server variable', isRefused: (option) => option.serverVariable !== null },
  { reason: 'a default value', isRefused: (option) => option.defaultValue !== null },
  { reason: 'sent beside its scheme', isRefused: (option) => option.transport !== null },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (option) => !isWritablePythonName(option.name),
  },
];

/** What the skeleton refuses about a top-level resource: anything but HTTP methods. */
export const resourceScopeRules: ReadonlyArray<IScopeRule<IResourceModel>> = [
  { reason: 'sub-resources', isRefused: (resource) => resource.subresources.length > 0 },
  { reason: 'a websocket method', isRefused: (resource) => resource.webSocketMethod !== null },
  {
    reason: 'webhook-unwrap methods',
    isRefused: (resource) => resource.webhookUnwrapMethods.length > 0,
  },
  { reason: 'custom: true', isRefused: (resource) => resource.isCustom },
  { reason: 'default headers', isRefused: (resource) => resource.defaultHeaders.length > 0 },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (resource) => !isWritablePythonName(resource.name),
  },
];

/**
 * Says whether a parameter is one the skeleton writes: a required string path parameter, positional,
 * under a name Python takes as it is.
 */
function isWrittenParameter(parameter: IParameterModel): boolean {
  return (
    parameter.location === ParameterLocation.path &&
    parameter.isPositional &&
    findScalarAnnotation(parameter.type) === 'str' &&
    isWritablePythonName(parameter.name)
  );
}

/**
 * What the skeleton refuses about a method: it writes a GET with string path parameters only, whose
 * JSON response is a declared model.
 */
export const methodScopeRules: ReadonlyArray<IScopeRule<IMethodModel>> = [
  {
    reason: 'an HTTP verb other than GET',
    isRefused: (method) => method.httpMethod !== HttpMethod.get,
  },
  { reason: 'an alias', isRefused: (method) => method.aliasOf !== null },
  {
    reason: 'parameters other than string path parameters',
    isRefused: (method) => !method.parameters.every(isWrittenParameter),
  },
  { reason: 'a request body', isRefused: (method) => method.requestMediaType !== null },
  { reason: 'streaming', isRefused: (method) => method.streaming !== null },
  { reason: 'pagination', isRefused: (method) => method.pagination !== null },
  { reason: 'request defaults', isRefused: (method) => method.requestDefaults !== null },
  { reason: 'unmodelled shapes', isRefused: (method) => method.unmodelledShapes.length > 0 },
  {
    reason: 'a response that is not a declared model',
    isRefused: (method) =>
      method.responseKind !== ResponseKind.json ||
      method.responseEnvelopeProperty !== null ||
      method.responseType?.kind !== TypeReferenceKind.model ||
      method.responseType.isNullable,
  },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (method) => !isWritablePythonName(method.name),
  },
];

/** What the skeleton refuses about a declared model: anything but an object of scalar fields. */
export const modelScopeRules: ReadonlyArray<IScopeRule<IModelDefinition>> = [
  {
    reason: 'a field that is not a scalar, or is nullable',
    isRefused: (model) =>
      model.properties.some((property) => findScalarAnnotation(property.type) === null),
  },
  {
    reason: 'a field whose name is no snake_case Python identifier',
    isRefused: (model) =>
      model.properties.some((property) => !isWritablePythonName(property.wireName)),
  },
  {
    reason: 'a field excluded from Python',
    isRefused: (model) =>
      model.properties.some((property) => property.excludedTargets.includes(pythonTarget)),
  },
  { reason: 'additional properties', isRefused: (model) => model.additionalProperties !== null },
  {
    reason: 'a composition',
    isRefused: (model) =>
      model.composedModels.length > 0 ||
      model.unmergedTypes.length > 0 ||
      model.nonObjectType !== null,
  },
  { reason: 'an alias', isRefused: (model) => model.aliasOf !== null },
  { reason: 'naming overrides', isRefused: (model) => model.namingOverrides.length > 0 },
];
