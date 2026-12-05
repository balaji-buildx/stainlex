import {
  type IClientOptionModel,
  type IModelDefinition,
  type IMethodModel,
  type IParameterModel,
  type IResourceModel,
  type ISecuritySchemeModel,
  OptionTransportLocation,
  ParameterLocation,
  PrimitiveKind,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import type { IPythonNameScope } from '../interfaces/i-python-name-scope.js';
import type { IPythonResourceLocation } from '../interfaces/i-python-resource-location.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';
import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import { bodyBoundNames } from './body-bound-names.constant.js';
import { isJoinedHeaderList } from './header-parameters.constant.js';
import { isWritablePythonName, toPythonName } from './python-identifier.constant.js';
import { clientMemberNames, resourceMemberNames } from './python-keywords.constant.js';
import { pythonSkeletonOwner, pythonTarget } from './python-target.constant.js';
import { listWrittenWebhookMethods } from './webhook-method.constant.js';
import { findScalarAnnotation } from './written-primitives.constant.js';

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
 * also sent beside its scheme (but for a repeat of its API key scheme's own query parameter, which
 * `toSchemeSentOption` reads as the scheme's own, task 478), and an option of no scheme sent as a
 * query, body or path parameter.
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
 * What the writer refuses about a webhooks resource's own config, as `resourceScopeRules` but for
 * its name, which is written as it is: one that is no snake_case identifier is refused, not cased,
 * since the one pinned webhooks resource, L's `webhooks`, is already snake_case and no pinned SDK
 * shows one renamed (`L resources/webhooks.py@a345491`; task 476 fix round). A keyword name is
 * refused once, by this rule.
 */
export const webhookResourceScopeRules: ReadonlyArray<IScopeRule<IResourceModel>> = [
  { reason: 'custom: true', isRefused: (resource) => resource.isCustom },
  {
    reason:
      'a webhooks resource name that is no snake_case Python identifier, which no pinned SDK shows renamed',
    isRefused: (resource) => !isWritablePythonName(resource.name),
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
 * What the writer refuses about any written resource's members: a method named like one of its
 * written sub-resources, whose cached property would replace the method in the class (or the other
 * way round). No pinned Python SDK shows one (475 review M-3), so it is re-owned on F22.
 */
export const resourceMemberScopeRules: ReadonlyArray<IScopeRule<IPythonResourceLocation>> = [
  {
    reason: 'a method named like one of its sub-resources, which no pinned Python SDK shows',
    isRefused: ({ resource, subresources }) =>
      resource.methods.some(
        ({ name, excludedTargets }) =>
          !excludedTargets.includes(pythonTarget) &&
          subresources.some(({ propertyPath }) => propertyPath.at(-1) === name),
      ),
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
 * Where a method's name lands: its resource class, beside `with_raw_response`,
 * `with_streaming_response` and the resource base's private members (`resourceMemberNames`).
 */
export const resourceClassNameScope: IPythonNameScope = {
  owner: 'resource class',
  memberNames: resourceMemberNames,
  importedNames: [],
  isPrivateNameTaken: true,
  isParameter: false,
  paramsModuleName: null,
};

/**
 * Where a sub-resource's name lands: a property of its parent's resource class (and of its wrapper
 * classes), and the parameter of its own wrapper classes' `__init__(self, <name>: ...)`
 * (`ResourceWrapperService.renderWrapperClasses`).
 */
export const subresourceNameScope: IPythonNameScope = {
  ...resourceClassNameScope,
  isParameter: true,
};

/**
 * Where a parameter's name lands: a generated method's signature, after its `self`.
 *
 * @param paramsModuleName - the module the method's body reads its params type from, such as
 *   `card_create_params`, or `null` when it has none.
 * @returns the scope.
 */
export function toParameterNameScope(paramsModuleName: string | null): IPythonNameScope {
  return {
    owner: 'method',
    memberNames: [],
    importedNames: [],
    isPrivateNameTaken: false,
    isParameter: true,
    paramsModuleName,
  };
}

/**
 * Where a top-level resource's name lands: a property of the client classes, beside the client's
 * members (`clientMemberNames`), its options and its private members, and the parameter of its own
 * wrapper classes' `__init__`.
 *
 * @param optionNames - the client's option names, each an attribute of the client.
 * @returns the scope.
 */
export function toClientNameScope(optionNames: readonly string[]): IPythonNameScope {
  return {
    owner: 'client',
    memberNames: [...clientMemberNames, ...optionNames],
    importedNames: [],
    isPrivateNameTaken: true,
    isParameter: true,
    paramsModuleName: null,
  };
}

/**
 * The writer's one Python identifier-clash check, run on every name it emits at every resource
 * level: each resource's property name (top-level or sub-resource, HTTP or webhooks), each method's
 * name and each parameter's name, and the `…Typed` class name of an object with properties and a map
 * against its module's other classes (task 480). A name clashes when the class it lands on already has a member of
 * that name, which one definition would silently replace (P1), or when it is `self`, which a
 * parameter cannot take beside the method's own (`def __init__(self, self: ...)` does not parse). No
 * pinned Python SDK shows either renamed, so both are refused (tasks 475 and 476 fix round 3). A
 * name of any scope also clashes when it is one the holder's module imports (`importedNames`) or one
 * the generated module binds (`bodyBoundNames`), and a
 * parameter when it is its method's params module (`IPythonNameScope.paramsModuleName`), which the
 * name would shadow or be shadowed by (task 476-S).
 *
 * @param name - the name, as Python writes it.
 * @param scope - where it lands.
 * @returns the refusal check: the first clash, or not refused.
 */
export function toNameClashRefusal(name: string, scope: IPythonNameScope): IRefusalCheck {
  const checks: readonly IRefusalCheck[] = [
    {
      isRefused: scope.isParameter && name === 'self',
      reason: "the name self, which a generated method's first parameter already has",
    },
    {
      isRefused: scope.memberNames.includes(name),
      reason: `the name of the ${scope.owner} member ${name}`,
    },
    {
      isRefused: scope.importedNames.includes(name),
      reason: `the name ${name}, which the generated modules import`,
    },
    {
      isRefused: scope.isPrivateNameTaken && name.startsWith('_'),
      reason: `a leading underscore, which the ${scope.owner}'s private members take`,
    },
    {
      isRefused: bodyBoundNames.includes(name),
      reason: `the name ${name}, which the generated code already binds for an imported helper or local`,
    },
    {
      isRefused: scope.paramsModuleName === name,
      reason: `the name ${name}, which the generated method body already uses for its params module`,
    },
  ];
  return checks.find(({ isRefused }) => isRefused) ?? { isRefused: false, reason: '' };
}

/**
 * The writer's refusal of a parameter's name, read as its argument is written
 * (`PythonLayoutService.listWrittenParameters`): a path or query parameter already cased, so only a
 * keyword is refused; a body field as it is, which must be a snake_case identifier, since no pinned
 * Python SDK shows a camelCase body field (UNCONFIRMED, task 476). A writable name is then checked
 * for a clash (`toNameClashRefusal`): `self`.
 *
 * @param parameter - the parameter, named as written.
 * @param paramsModulePath - the dotted path of the method's params module, which its body reads by
 *   the path's last segment, or `null` when it has none.
 * @returns the refusal check, refused for a name Python does not take.
 */
export function toParameterNameRefusal(
  parameter: IParameterModel,
  paramsModulePath: string | null,
): IRefusalCheck {
  if (!isWritablePythonName(parameter.name)) {
    return { isRefused: true, reason: 'a name that is no snake_case Python identifier' };
  }
  return toNameClashRefusal(
    parameter.name,
    toParameterNameScope(paramsModulePath?.split('.').at(-1) ?? null),
  );
}

/**
 * Turns a subject's refusal checks into its shapes.
 *
 * @param subject - what the checks are about, and where.
 * @param checks - the checks.
 * @returns one shape per refused check, in order.
 */
export function toRefusedShapes(
  subject: IShapeSubject,
  checks: readonly IRefusalCheck[],
): IUnwritableShape[] {
  return checks
    .filter(({ isRefused }) => isRefused)
    .map(({ reason }) => toNotYetWrittenShape(subject, reason));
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

/**
 * The writer's refusal of a positional parameter that is neither a string path parameter nor a raw
 * body's.
 *
 * @param parameter - the parameter.
 * @returns the refusal check.
 */
function toPositionalRefusal({ location, isPositional, type }: IParameterModel): IRefusalCheck {
  const isPath = location === ParameterLocation.path;
  const isRawBody = location === ParameterLocation.body;
  return {
    isRefused: isPositional && !isRawBody && (!isPath || findScalarAnnotation(type) !== 'str'),
    reason: 'positional, and no string path parameter',
  };
}

/** A dot or a hyphen, which only a model field is observed to write as `_` (task 409 review, M7). */
const nameSeparatorPattern = /[.-]/;

/**
 * The writer's refusals of a method parameter, the first that holds naming why it is refused
 * (`ResourceMethodPartsService`, see its class remarks): a location that is neither a path, a
 * keyword (query or body) nor a header written as A writes `betas` (`isJoinedHeaderList`, task 478;
 * any other header is still `a header parameter`); a positional parameter that is no string path
 * parameter; a path parameter that is neither positional nor a string (a string one is a required
 * keyword argument, M7 parity round 1); a name Python does not take; the Python name
 * of an earlier parameter, which the signature would declare twice (UNCONFIRMED, task 476); a wire
 * name with a dot or a hyphen, but for such a header, sent under its wire name; and a sent default.
 *
 * @param parameter - the parameter, named as written.
 * @param isNameTaken - whether an earlier parameter is written under its name.
 * @param modelsByName - the written models, which a header list's item is looked up in.
 * @param paramsModulePath - the dotted path of the method's params module, whose name the body
 *   binds (`toParameterNameRefusal`), or `null` when it has none.
 * @returns the checks, in order.
 */
export function listParameterRefusals(
  parameter: IParameterModel,
  isNameTaken: boolean,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
  paramsModulePath: string | null,
): readonly IRefusalCheck[] {
  const { location, isPositional } = parameter;
  const isPath = location === ParameterLocation.path;
  const isKeyword = location === ParameterLocation.query || location === ParameterLocation.body;
  const isHeader = isJoinedHeaderList(parameter, modelsByName);
  return [
    { isRefused: !isPath && !isKeyword && !isHeader, reason: `a ${location} parameter` },
    toPositionalRefusal(parameter),
    {
      isRefused: isPath && !isPositional && findScalarAnnotation(parameter.type) !== 'str',
      reason: 'a path parameter that is neither positional nor a string',
    },
    toParameterNameRefusal(parameter, paramsModulePath),
    { isRefused: isNameTaken, reason: `the Python name ${parameter.name} of another parameter` },
    {
      isRefused: !isHeader && nameSeparatorPattern.test(parameter.wireName),
      reason: 'a wire name with a dot or a hyphen',
    },
    toSentDefaultRefusal(parameter),
  ];
}
