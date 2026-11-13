import {
  type IClientOptionModel,
  type IMethodModel,
  type IResourceModel,
  type ISecuritySchemeModel,
  ParameterLocation,
  PrimitiveKind,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import { isWritablePythonName } from './python-identifier.constant.js';

/**
 * What the skeleton refuses about a client option: it writes only a string credential of a security
 * scheme, read from the argument or else its environment variable (task 414: any credential role,
 * required or not).
 */
export const optionScopeRules: ReadonlyArray<IScopeRule<IClientOptionModel>> = [
  { reason: 'not a string', isRefused: (option) => option.type !== PrimitiveKind.string },
  { reason: 'not a credential', isRefused: (option) => option.securitySchemeName === null },
  { reason: 'a server variable', isRefused: (option) => option.serverVariable !== null },
  { reason: 'a default value', isRefused: (option) => option.defaultValue !== null },
  { reason: 'sent beside its scheme', isRefused: (option) => option.transport !== null },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (option) => !isWritablePythonName(option.name),
  },
];

/**
 * What the skeleton refuses about a security scheme: a digest scheme, which no Python SDK shows and
 * F11 skips on every target (`Security/DigestAuthNotSupported`), and an API key in a cookie, which
 * F11 leaves to phase 2.
 */
export const schemeScopeRules: ReadonlyArray<IScopeRule<ISecuritySchemeModel>> = [
  { reason: 'a digest scheme', isRefused: ({ kind }) => kind === SecuritySchemeKind.digest },
  {
    reason: 'an API key in a cookie',
    isRefused: ({ kind, apiKeyLocation }) =>
      kind === SecuritySchemeKind.apiKey && apiKeyLocation === ParameterLocation.cookie,
  },
];

/**
 * What the writer refuses about a client option that only holds a webhook signing key
 * (`webhook_key_opt`): it is written as an optional string read from its argument, else its
 * environment variable (`L _client.py:138,181-183@a345491`).
 */
export const webhookKeyOptionScopeRules: ReadonlyArray<IScopeRule<IClientOptionModel>> = [
  { reason: 'not a string', isRefused: (option) => option.type !== PrimitiveKind.string },
  { reason: 'a credential', isRefused: (option) => option.securitySchemeName !== null },
  { reason: 'required', isRefused: (option) => option.isRequired },
  { reason: 'a server variable', isRefused: (option) => option.serverVariable !== null },
  { reason: 'a default value', isRefused: (option) => option.defaultValue !== null },
  { reason: 'sent beside its scheme', isRefused: (option) => option.transport !== null },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (option) => !isWritablePythonName(option.name),
  },
];

/**
 * What the skeleton refuses about a top-level resource: anything but HTTP methods and, in a
 * resource of its own, one webhook-unwrap method. A WebSocket method and the webhook shapes are
 * `WebhookScopeService`'s (task 416).
 */
export const resourceScopeRules: ReadonlyArray<IScopeRule<IResourceModel>> = [
  { reason: 'sub-resources', isRefused: (resource) => resource.subresources.length > 0 },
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
