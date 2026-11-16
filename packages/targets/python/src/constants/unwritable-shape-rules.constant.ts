import {
  type IClientOptionModel,
  type IMethodModel,
  type IParameterModel,
  type IResourceModel,
  type ISecuritySchemeModel,
  OptionTransportLocation,
  ParameterLocation,
  PrimitiveKind,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import type { IPythonResourceLocation } from '../interfaces/i-python-resource-location.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';
import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import { isWritablePythonName, toPythonName } from './python-identifier.constant.js';
import { pythonSkeletonOwner, pythonTarget } from './python-target.constant.js';
import { listWrittenWebhookMethods } from './webhook-method.constant.js';

/**
 * Describes one shape M5a has still to write: kind `notYetWritten`, owner F22 (M5), located where its
 * subject is (`PythonUnwritableShapeFinder`, `PythonModelShapeFinder`).
 *
 * @param subject - what the shape is about, and where.
 * @param reason - why it is refused.
 * @returns the shape, described `<subject>: <reason>`.
 */
export function toNotYetWrittenShape(subject: IShapeSubject, reason: string): IUnwritableShape {
  return {
    kind: UnwritableShapeKind.notYetWritten,
    specPointer: subject.specPointer,
    configKeyPath: subject.configKeyPath,
    owner: pythonSkeletonOwner,
    description: `${subject.description}: ${reason}`,
  };
}

/**
 * What the writer refuses about a client option: it writes a string option read from the argument or
 * else its environment variable, a credential of a security scheme (task 414: any credential role,
 * required or not) or an option of no scheme, which `send_in_header` may send in a header on every
 * request (task 435; `P _client.py:113-114,235-241,537-544@5e36cd3`, openai-python v2.53.0, ON-66).
 *
 * @remarks
 * Re-owned on F22 by task 435, no pinned Python SDK showing them: a server variable (no `{var}` in a
 * pinned environment URL), a default value (no pinned client falls back to a literal), a credential
 * also sent beside its scheme, and an option of no scheme sent as a query, body or path parameter.
 * An option name that is no snake_case identifier stays refused, not cased: no pinned Python SDK
 * shows an option renamed (UNCONFIRMED, task 476).
 */
export const optionScopeRules: ReadonlyArray<IScopeRule<IClientOptionModel>> = [
  { reason: 'not a string', isRefused: (option) => option.type !== PrimitiveKind.string },
  { reason: 'a server variable', isRefused: (option) => option.serverVariable !== null },
  { reason: 'a default value', isRefused: (option) => option.defaultValue !== null },
  {
    reason: 'sent beside its scheme',
    isRefused: (option) => option.securitySchemeName !== null && option.transport !== null,
  },
  {
    reason: 'sent outside a header',
    isRefused: ({ securitySchemeName, transport }) =>
      securitySchemeName === null &&
      transport !== null &&
      transport.location !== OptionTransportLocation.header,
  },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (option) => !isWritablePythonName(option.name),
  },
];

/**
 * What the writer refuses about a security scheme: a digest scheme, which no Python SDK shows and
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
 * What the writer refuses about a resource: anything but HTTP methods, its written sub-resources
 * and, in a top-level resource of its own, one webhook-unwrap method. A top-level resource's
 * WebSocket method and webhook shapes are `WebhookScopeService`'s (task 416); a sub-resource's are
 * `subresourceScopeRules`'. Its name is cased first (`toPythonName`: `trip-details` is
 * `trip_details`, `O _client.py:299@b90fe1f`, task 476), so only a name casing makes no identifier
 * of is refused.
 */
export const resourceScopeRules: ReadonlyArray<IScopeRule<IResourceModel>> = [
  { reason: 'custom: true', isRefused: (resource) => resource.isCustom },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (resource) => !isWritablePythonName(toPythonName(resource.name)),
  },
];

/**
 * What the writer refuses about a sub-resource beside `resourceScopeRules`: a webhook-unwrap or
 * WebSocket method, which no pinned Python SDK shows below the top level, and a Python name its
 * parent shares (`foo_bar` under `foo-bar` too), whose module would be the parent's own
 * (`resources/<name>/<name>.py`). Each is
 * re-owned on F22 with that reason.
 */
export const subresourceScopeRules: ReadonlyArray<IScopeRule<IPythonResourceLocation>> = [
  {
    reason: 'webhook-unwrap methods in a sub-resource, which no pinned Python SDK shows',
    isRefused: ({ resource }) => listWrittenWebhookMethods(resource).length > 0,
  },
  {
    reason: 'a WebSocket method in a sub-resource, which no pinned Python SDK shows',
    isRefused: ({ resource: { webSocketMethod } }) =>
      webSocketMethod !== null && !webSocketMethod.excludedTargets.includes(pythonTarget),
  },
  {
    reason: "a sub-resource named like its parent, whose module would be the parent's own",
    isRefused: ({ propertyPath }) => propertyPath.at(-2) === propertyPath.at(-1),
  },
];

/**
 * What the writer refuses about a method before writing it: an alias, a `max_retries` request
 * default (task 435: no pinned Python SDK shows one, re-owned on F22), an unmodelled shape, or a name
 * Python does not take as it is (no pinned Python SDK shows a method renamed: UNCONFIRMED, task
 * 476). Everything else about a method is
 * refused by the code that writes it (`ResourceMethodService`, `ParamsFileService`), which the scope
 * check runs (task 410).
 */
export const methodScopeRules: ReadonlyArray<IScopeRule<IMethodModel>> = [
  { reason: 'an alias', isRefused: (method) => method.aliasOf !== null },
  {
    reason: 'a max_retries request default',
    isRefused: ({ requestDefaults }) => (requestDefaults?.maxRetries ?? null) !== null,
  },
  { reason: 'unmodelled shapes', isRefused: (method) => method.unmodelledShapes.length > 0 },
  {
    reason: 'a name that is no snake_case Python identifier',
    isRefused: (method) => !isWritablePythonName(method.name),
  },
];

/**
 * The writer's refusal of a parameter's name. A path or query parameter is cased first
 * (`toPythonName`), as O writes `agencyID` as `agency_id` and `latSpan` as `lat_span`
 * (`O resources/agency.py:45`, `resources/stops_for_location.py:48@b90fe1f`, task 476), so only a
 * keyword is refused. Any other parameter, a body field, must be a snake_case identifier as it is:
 * no pinned Python SDK shows a camelCase body field (UNCONFIRMED).
 *
 * @param parameter - the parameter.
 * @returns the refusal check, refused for a name Python does not take.
 */
export function toParameterNameRefusal(parameter: IParameterModel): IRefusalCheck {
  const isCased =
    parameter.location === ParameterLocation.path || parameter.location === ParameterLocation.query;
  return {
    isRefused: !isWritablePythonName(isCased ? toPythonName(parameter.name) : parameter.name),
    reason: 'a name that is no snake_case Python identifier',
  };
}

/**
 * Names each of a method's parameters by its Python name (`toPythonName`), the name its argument is
 * written under, and refuses two parameters of one Python name (`fooBar` beside `foo_bar`), which the
 * signature would declare twice. No pinned SDK shows how Stainless tells them apart (UNCONFIRMED,
 * task 476).
 *
 * @param parameters - the method's parameters, not excluded from Python, whose names
 *   `toParameterNameRefusal` has passed.
 * @param subject - the method, which the refusal names.
 * @returns the parameters, each named by its Python name.
 * @throws UnwritableSdkModelException for two parameters of one Python name.
 */
export function requirePythonNamedParameters(
  parameters: readonly IParameterModel[],
  subject: string,
): IParameterModel[] {
  const named = parameters.map((parameter) => ({
    ...parameter,
    name: toPythonName(parameter.name),
  }));
  const repeated = named.find(
    ({ name }, index) => named.findIndex((other) => other.name === name) !== index,
  );
  if (repeated !== undefined) {
    throw new UnwritableSdkModelException(
      pythonTarget,
      subject,
      `parameter ${repeated.wireName}: the Python name ${repeated.name} of another parameter`,
    );
  }
  return named;
}

/**
 * The writer's refusal of a default the SDK would send when the caller omits the value:
 * `x-stainless-useDefault` with a usable default, the predicate the TypeScript writer sends one on
 * (`RequestEntryService`). No pinned Python SDK shows a sent default (UNCONFIRMED, re-owned on F22
 * under ON-65). An invalid default is already null and reported as `OAS/InvalidDefault`, so a flag
 * without one leaves a plain parameter (task 425 fix round 1).
 *
 * @param parameter - the parameter.
 * @returns the refusal check, refused for a default the SDK would send.
 */
export function toSentDefaultRefusal(parameter: IParameterModel): IRefusalCheck {
  return {
    isRefused: parameter.isDefaultSent && parameter.defaultValue !== null,
    reason: 'a default sent by x-stainless-useDefault, which no pinned Python SDK shows',
  };
}
