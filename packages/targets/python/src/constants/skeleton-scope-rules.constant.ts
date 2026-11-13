import {
  CredentialRole,
  type IClientOptionModel,
  type IMethodModel,
  type IResourceModel,
  PrimitiveKind,
} from '@stainlex/sdk-model';

import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import { isWritablePythonName } from './python-identifier.constant.js';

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
 * What the writer refuses about a method before writing it: an alias, pagination, request defaults,
 * an unmodelled shape, or a name Python does not take as it is. Everything else about a method is
 * refused by the code that writes it (`ResourceMethodService`, `ParamsFileService`), which the scope
 * check runs (task 410).
 */
export const methodScopeRules: ReadonlyArray<IScopeRule<IMethodModel>> = [
  { reason: 'an alias', isRefused: (method) => method.aliasOf !== null },
  { reason: 'pagination', isRefused: (method) => method.pagination !== null },
  { reason: 'request defaults', isRefused: (method) => method.requestDefaults !== null },
  { reason: 'unmodelled shapes', isRefused: (method) => method.unmodelledShapes.length > 0 },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (method) => !isWritablePythonName(method.name),
  },
];

/**
 * INTERIM (task 410): what the writer can write but the runtime on this branch cannot send yet, so a
 * real build refuses it. `Stream` and the `stream=` request are task 407's. Delete the rule when it
 * lands; the resource services already write the shape (unit-tested).
 */
export const interimMethodScopeRules: ReadonlyArray<IScopeRule<IMethodModel>> = [
  {
    reason: 'streaming (the runtime streams from task 407)',
    isRefused: (method) => method.streaming !== null,
  },
];
