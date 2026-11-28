import {
  HttpMethod,
  type IClientModel,
  type IEnvironmentModel,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IPropertyModel,
  type IResourceModel,
  isParameterFilledBySdk,
  ParameterLocation,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { goTarget, sharedResourceName } from './go-target.constant.js';

/**
 * The owner every shape the Go skeleton refuses names: F23's writer, built in M5 (phase 2 plan).
 */
export const goShapeOwner = 'F23 (M5)';

/**
 * The owner of what the M5 design re-owns for want of a source (§5): the six `Config/NotYetHonoured`
 * options of §3.2, among them `x-stainless-nominal` and `x-stainless-go-rename-response-model`.
 */
export const goPhase3Owner = 'phase 3, re-check on new evidence';

/**
 * Builds one shape the Go writer refuses (`Unsupported/NotYetWritten`), the one builder every Go
 * refusal goes through (M5b task 460, as the Python writer's `toNotYetWrittenShape` since task 417).
 *
 * @param description - what it is, naming its subject.
 * @param specPointer - its spec node, or `null`.
 * @param configKeyPath - the config key that makes it, or `null`.
 * @param owner - who writes it: F23's M5 writer unless the design re-owns it.
 * @returns the shape.
 */
export const toGoNotYetWrittenShape = (
  description: string,
  specPointer: string | null,
  configKeyPath: string | null,
  owner: string = goShapeOwner,
): IUnwritableShape => ({
  kind: UnwritableShapeKind.notYetWritten,
  specPointer,
  configKeyPath,
  owner,
  description,
});

/**
 * The HTTP verbs the skeleton writes, through `http.Method<Verb>` (H:image.go:53@8dd4897); the rest
 * are refused.
 */
export const writtenHttpMethods: ReadonlyMap<HttpMethod, string> = new Map([
  [HttpMethod.get, 'http.MethodGet'],
  [HttpMethod.post, 'http.MethodPost'],
  [HttpMethod.put, 'http.MethodPut'],
  [HttpMethod.patch, 'http.MethodPatch'],
  [HttpMethod.delete, 'http.MethodDelete'],
]);

/**
 * The `http.Method<Verb>` constant of a method the shape finder let through.
 *
 * @param method - a written method.
 * @returns the constant, for example `http.MethodGet`.
 * @throws UnwritableSdkModelException for a verb the skeleton refuses (a missed shape).
 */
export const requireHttpMethodConstant = (method: IMethodModel): string => {
  const constant = writtenHttpMethods.get(method.httpMethod);
  if (constant === undefined) {
    throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its HTTP verb');
  }
  return constant;
};

/**
 * The resources the Go target writes: the top-level ones not excluded from it, in config order.
 *
 * @param resources - the SDK model's resources.
 * @returns the written resources.
 */
export const listWrittenResources = (resources: readonly IResourceModel[]): IResourceModel[] =>
  resources.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));

/**
 * Whether the Go target writes an environment's function: one whose URL holds no `{variable}`, as
 * no pin shows how a variable is filled (`GoClientOptionsService`).
 *
 * @param environment - a client environment.
 * @returns whether it is written.
 */
export const isWrittenEnvironment = ({ baseUrl }: Pick<IEnvironmentModel, 'baseUrl'>): boolean =>
  !baseUrl.includes('{');

/**
 * Whether the client sends each operation only the credentials its own security lists (F11
 * contract 5): per-endpoint security is on and the client has a scheme to select. Each method then
 * gives `requestconfig.WithSecurity` its alternatives, and `internal/requestconfig/security.go`
 * picks one (M5c task 458-P, UNCONFIRMED: no pinned Go SDK has per-endpoint security).
 *
 * @param client - the client model.
 * @returns whether the selection is written.
 */
export const hasSecuritySelection = ({
  isPerEndpointSecurity,
  securitySchemes,
}: Pick<IClientModel, 'isPerEndpointSecurity' | 'securitySchemes'>): boolean =>
  isPerEndpointSecurity && securitySchemes.length > 0;

/**
 * The methods of a resource the Go target writes: those not excluded from it, in config order.
 *
 * @param methods - a resource's methods.
 * @returns the written methods.
 */
export const listWrittenMethods = (methods: readonly IMethodModel[]): IMethodModel[] =>
  methods.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));

/**
 * A method's path arguments, in path order: its path parameters the SDK does not fill itself.
 *
 * @param method - a written method.
 * @returns the parameters.
 */
export const listPathArguments = (method: IMethodModel): IParameterModel[] =>
  method.parameters
    .filter(
      (parameter) =>
        parameter.location === ParameterLocation.path && !isParameterFilledBySdk(parameter),
    )
    .sort(
      (first, second) =>
        method.path.indexOf(`{${first.wireName}}`) - method.path.indexOf(`{${second.wireName}}`),
    );

/**
 * Whether a parameter is the body field a dual-mode streaming method's `param_discriminator` names
 * (F14). A Go params struct has no such field: the non-streaming method leaves it out and its
 * `<Method>Streaming` twin sets it through `option.WithJSONSet(<name>, true)`, so one params type
 * serves both (A:message.go:55-91@80df704; `MessageNewParams` has no `stream` field, :9089). Every
 * field list below drops it, so the struct, the driver's arguments and the name checks agree.
 *
 * @param method - a written method.
 * @param parameter - one of its parameters.
 * @returns whether it is the stream switch.
 */
export const isStreamSwitch = (method: IMethodModel, parameter: IParameterModel): boolean =>
  parameter.location === ParameterLocation.body &&
  method.streaming !== null &&
  parameter.wireName === method.streaming.paramDiscriminator;

/**
 * A method's JSON body fields: its body parameters the SDK does not fill itself and Go does not
 * exclude (`x-stainless-skip`).
 *
 * @param method - a written method.
 * @returns the parameters, in model order.
 */
export const listBodyFields = (method: IMethodModel): IParameterModel[] =>
  method.parameters.filter(
    (parameter) =>
      parameter.location === ParameterLocation.body &&
      !isParameterFilledBySdk(parameter) &&
      !parameter.excludedTargets.includes(goTarget) &&
      !isStreamSwitch(method, parameter),
  );

/**
 * A method's query fields: its query parameters the SDK does not fill itself and Go does not
 * exclude. v2 writes them into the params struct (task 449), and so does v1 (task 457). A query
 * constant the SDK fills is refused on v2 (`ParamTypeService`), as no pin shows one.
 *
 * @param method - a written method.
 * @returns the parameters, in the SDK model's order.
 */
export const listQueryFields = (method: IMethodModel): IParameterModel[] =>
  method.parameters.filter(
    (parameter) =>
      parameter.location === ParameterLocation.query &&
      !isParameterFilledBySdk(parameter) &&
      !parameter.excludedTargets.includes(goTarget),
  );

/**
 * The fields of a v1 method's params struct: its JSON body fields, else its query fields
 * (O:arrivalanddeparture.go:756-789@f279718). A method with both is refused, as no v1 pin shows
 * one.
 *
 * @param method - a written method.
 * @returns the fields.
 */
export const listV1ParamsFields = (method: IMethodModel): IParameterModel[] => {
  const bodyFields = listBodyFields(method);
  return bodyFields.length > 0 ? bodyFields : listQueryFields(method);
};

/**
 * A v2 method's JSON or multipart body fields, the constants the SDK fills in among them: v2 writes
 * such a constant as an elidable `constant.<Name>` field that marshals its value when left zero
 * (A:message.go:6613-6614@80df704), so it is a field, never dropped. A positional body, the whole
 * body as one argument (`findRawBody`), is not a field.
 *
 * @param method - a written method.
 * @returns the parameters, in the SDK model's order.
 */
export const listV2BodyFields = (method: IMethodModel): IParameterModel[] =>
  method.parameters.filter(
    (parameter) =>
      parameter.location === ParameterLocation.body &&
      !parameter.isPositional &&
      !parameter.excludedTargets.includes(goTarget) &&
      !isStreamSwitch(method, parameter),
  );

/**
 * A v2 method's header fields: its header parameters the SDK does not fill itself and Go does not
 * exclude. Each is sent through `option.WithHeaderAdd` per item, never encoded with the body or the
 * query string (A:betamessage.go:55-57@80df704).
 *
 * @param method - a written method.
 * @returns the parameters, in the SDK model's order.
 */
export const listHeaderFields = (method: IMethodModel): IParameterModel[] =>
  method.parameters.filter(
    (parameter) =>
      parameter.location === ParameterLocation.header &&
      !isParameterFilledBySdk(parameter) &&
      !parameter.excludedTargets.includes(goTarget),
  );

/**
 * The fields of a v2 method's body or query string: its body fields, else its query fields. A
 * method with both is refused (`ParamTypeService.listUnwrittenMethodParams`), as no pin shows one.
 *
 * @param method - a written method.
 * @returns the fields.
 */
export const listEncodedFields = (method: IMethodModel): IParameterModel[] => {
  const bodyFields = listV2BodyFields(method);
  return bodyFields.length > 0 ? bodyFields : listQueryFields(method);
};

/**
 * The fields of a v2 method's params struct: its body or query fields, then its header fields,
 * which follow every other field in all 26 of A's params structs with one
 * (`BetaFileListParams`, A:betafile.go:205-219@80df704).
 *
 * @param method - a written method.
 * @returns the fields.
 */
export const listParamsFields = (method: IMethodModel): IParameterModel[] => [
  ...listEncodedFields(method),
  ...listHeaderFields(method),
];

/**
 * The name of a v2 method's params argument.
 *
 * @remarks
 * - With no header field: `query` when it sends only query fields, else `body`, as in all 26 H
 *   methods with a params argument and no path field in it (H:volume.go:46, 54@8dd4897).
 * - With a header field beside body or query fields: `params` (A:betamessage.go:54,
 *   betafile.go:48, 122@80df704). A's query beside a header is only on paginated `List` methods, which take `params` too
 *   (A:betafile.go:48@80df704), so pagination leaves the name alone.
 * - With header fields alone: `query` on a GET (A:betafile.go:90, 106@80df704), `body` on a
 *   DELETE or POST (A:betafile.go:74, betamessagebatch.go:153@80df704); other verbs are refused.
 *
 * @param method - a written method with params fields.
 * @returns the argument name.
 */
export const toParamsArgumentName = (method: IMethodModel): string => {
  const hasEncodedFields = listEncodedFields(method).length > 0;
  if (listHeaderFields(method).length > 0) {
    if (hasEncodedFields) {
      return 'params';
    }
    return method.httpMethod === HttpMethod.get ? 'query' : 'body';
  }
  return listV2BodyFields(method).length > 0 ? 'body' : 'query';
};

/**
 * Whether a v2 method sends its params argument to `requestconfig`: not when it holds only header
 * fields, which the method sends itself, so `nil` goes in its place (A:betafile.go:85@80df704).
 *
 * @param method - a written method with params fields.
 * @returns whether the argument is sent.
 */
export const isParamsArgumentSent = (method: IMethodModel): boolean =>
  listEncodedFields(method).length > 0;

/**
 * The properties a model's response struct declares: those Go does not exclude, less the
 * write-only ones, which the server never returns (F19).
 *
 * @remarks
 * A Go SDK declares a response struct and a params form apart, so each side drops what it never
 * carries; the SDK model keeps both markers on a declared model for that (D79). No pinned Go SDK
 * shows a spec with either marker, so the drop is UNCONFIRMED against Stainless's output.
 *
 * @param properties - a declared model's properties.
 * @returns the properties, in model order.
 */
export const listResponseProperties = (properties: readonly IPropertyModel[]): IPropertyModel[] =>
  properties.filter(
    ({ excludedTargets, isWriteOnly }) => !excludedTargets.includes(goTarget) && !isWriteOnly,
  );

/**
 * The properties a model's params form declares: those Go does not exclude, less the read-only
 * ones, which a request never sends (F19; UNCONFIRMED as `listResponseProperties` is).
 *
 * @param properties - a declared model's properties.
 * @returns the properties, in model order.
 */
export const listRequestProperties = (properties: readonly IPropertyModel[]): IPropertyModel[] =>
  properties.filter(
    ({ excludedTargets, isReadOnly }) => !excludedTargets.includes(goTarget) && !isReadOnly,
  );

/**
 * The declared models a type names: itself when a model, its items when a list, its variants when
 * a union. Inline objects and maps are refused elsewhere, so they name none.
 *
 * @param type - a property's or a model's type.
 * @returns the model names, in the order the type reaches them.
 */
export const listReferencedModelNames = (type: TypeReference): string[] => {
  if (type.kind === TypeReferenceKind.model) {
    return [type.name];
  }
  if (type.kind === TypeReferenceKind.array) {
    return listReferencedModelNames(type.items);
  }
  return type.kind === TypeReferenceKind.union
    ? type.variants.flatMap((variant) => listReferencedModelNames(variant.type))
    : [];
};

/**
 * Whether Go writes a declared model in package `shared`: it is declared directly under `$shared` and
 * not excluded from Go. The one rule that places a model (`SharedFileService`) and refers to it
 * (`GoTypeService.qualifyModelName`).
 *
 * @param definition - a declared model.
 * @returns whether it is a written `$shared` model.
 */
export const isSharedModel = ({
  resourcePath,
  excludedTargets,
}: Pick<IModelDefinition, 'resourcePath' | 'excludedTargets'>): boolean =>
  resourcePath.length === 1 &&
  resourcePath[0] === sharedResourceName &&
  !excludedTargets.includes(goTarget);
