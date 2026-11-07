import {
  HttpMethod,
  type ICasingModel,
  type IHeaderEntryModel,
  type IMethodModel,
  type ISdkModel,
  isParameterFilledBySdk,
  isParameterRequiredInSignature,
  isParamsField,
  isPositionalArgument,
  ParameterLocation,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import {
  mixedParamsArgument,
  paramsArgumentByLocation,
} from '../constants/params-argument-names.constant.js';
import {
  isParamsDestructured,
  isParamsLocationWritten,
  listParamsLocations,
} from '../constants/params-argument.constant.js';
import { resolveAcceptMediaType } from '../constants/accept-media-type.constant.js';
import { resolveContentTypeMediaType } from '../constants/content-type-media-type.constant.js';
import { toPathFallbackMethod } from '../constants/path-transport.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IMethodOwner } from '../interfaces/i-method-owner.js';
import type { IRequestEntries } from '../interfaces/i-request-entries.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';

/**
 * Writes one SDK method as a method of its resource class:
 * `retrieve(accountID: string, options?: RequestOptions): APIPromise<Account>`.
 *
 * @remarks
 * Positional parameters come first, named like `IParameterModel.name` and camelCased, then the
 * params object, then the per-call `RequestOptions` (F21, idioms). Path parameters are
 * percent-encoded into the path; a positional query or body parameter, and a body sent whole, go
 * where `RequestEntryService` places them. An optional positional parameter is `name?: T`, or
 * `name: T | undefined` when a required argument follows it (UNCONFIRMED, D38).
 *
 * The params argument is named `body` or `query` when all its fields travel there, and `params`
 * when they travel in more than one place or any of them builds the path (a method with two path
 * parameters has only the last one positional, F6). A `params` argument is destructured first:
 * path fields build the path, query fields go in `query` and the rest is the `body`, as the
 * reference SDK writes it (`const { include, ...body } = params`).
 *
 * The resource's default headers (`default_request_options.headers`, its ancestors' included, F10)
 * open the method's own headers object, so the method's `Content-Type`, header parameters and
 * `Accept` follow and win, and the caller's `options.headers` wins over all of them (M2a task 27,
 * UNCONFIRMED).
 *
 * A method's own `default_request_options` are written as `{ …entries, timeout: 2000, maxRetries: 0,
 * ...options }` (ruling M2-Q45, D79), so the caller's request options win over them.
 *
 * A path parameter a client option fills (`send_as_path_param`) is optional in the signature and the
 * params type, falling back to the option (`toPathFallbackMethod`; ruling N6, UNCONFIRMED).
 *
 * A soft-required parameter is required in the signature, and an unwrapped response is unwrapped
 * from its envelope (F6). A method that ignores its JSON response sends an `Accept` of any media
 * type (erratum 40-R2), and one whose success media type is not `application/json` asks for that
 * type (T12). Anything else, a cookie parameter and a body sent whole beside
 * params fields among them (F19), is listed by
 * `MethodShapeService.listMethodShapes` rather than written approximately, and a target with any is
 * not written.
 */
export class ResourceMethodService {
  /**
   * @param parts - the services that case names, write types, build the request scope, write the
   *   doc comment, and write how the params reach the request.
   */
  constructor(private readonly parts: IResourceMethodParts) {}

  /**
   * Builds the class member for one method.
   *
   * @param owner - the resource class (or client class) that holds the method: its path, for error
   *   messages, how it reaches the client's HTTP helpers, and the headers the resource sends.
   * @param modelMethod - the method, as the SDK model holds it.
   * @param model - the SDK model, whose casing words the method and argument names, whose models
   *   say whether a composed body requires a field, and whose client options a request falls back to.
   * @returns the member. Its doc comment is the `@deprecated` tag, or none: the SDK model carries
   *   no method description yet. An alias is written as a whole method of its own name, calling the
   *   same endpoint with the same types as its target (UNCONFIRMED, D38: how Stainless's TypeScript
   *   writes an alias is not documented).
   * @throws UnwritableSdkModelException for params with no argument or type to send them as, which
   *   `MethodShapeService.listMethodShapes` lists first.
   */
  buildMethodMember(
    owner: IMethodOwner,
    modelMethod: IMethodModel,
    model: ISdkModel,
  ): ITypeScriptMember {
    const { casing, client } = model;
    const method = toPathFallbackMethod(modelMethod, client);
    const requestScope = this.parts.typePositionService.buildScope(
      TypePosition.request,
      model.models,
    );
    const responseScope = this.parts.typePositionService.buildScope(
      TypePosition.response,
      model.models,
    );
    const subject = `method ${owner.path}.${method.name}`;
    const paramsArgument = this.resolveParamsArgument(subject, method);
    const isParamsRequired = this.hasRequiredParams(method, requestScope);
    const [statements, entries] = this.parts.requestEntryService.renderRequestEntries(
      method,
      paramsArgument,
      { casing, requestScope, isParamsRequired, client, clientReference: owner.clientReference },
    );
    const signature = [
      ...this.renderPositionalArguments(method, casing, requestScope, isParamsRequired),
      ...(paramsArgument === null
        ? []
        : [this.renderParamsArgument(subject, method, paramsArgument, requestScope)]),
      'options?: RequestOptions',
    ];
    const methodName = this.parts.typeScriptNamingService.toCamelCase(method.name, casing);
    const path = this.parts.requestEntryService.renderPath(method, casing, requestScope);
    const optionEntries = this.listOptionEntries(method, entries, owner.defaultHeaders, model);
    const [returnType, listCall] =
      method.pagination === null
        ? [`APIPromise<${this.renderResponseType(method, responseScope)}>`, null]
        : this.renderListCall(method, path, optionEntries, model);
    const call =
      listCall === null
        ? this.renderRequestCall(
            owner.clientReference,
            method,
            `${path}, ${this.renderRequestOptions(optionEntries)}`,
            responseScope,
          )
        : `${owner.clientReference}.${listCall}`;
    return {
      docComment: this.parts.sourceFileRendererService.buildDocComment(null, method.deprecation),
      code: [
        `${methodName}(${signature.join(', ')}): ${returnType} {`,
        ...statements,
        `return ${call};`,
        '}',
      ].join('\n'),
    };
  }

  /**
   * Writes the options the HTTP helper is called with: the caller's `options` alone, or an object
   * of the entries `listOptionEntries` lists.
   *
   * @param optionEntries - the entries, from `listOptionEntries`.
   * @returns the options as TypeScript.
   */
  private renderRequestOptions(optionEntries: readonly string[]): string {
    return optionEntries.length === 1 ? 'options' : `{ ${optionEntries.join(', ')} }`;
  }

  /**
   * Lists the entries of the options the HTTP helper is called with: the request options, the
   * method's request defaults (`renderRequestDefaults`, M2a task 28), the spread options and, when
   * there is a header to send, one `headers` entry that merges them under
   * the caller's own headers with `buildHeaders`, so `options.headers` overrides a header parameter.
   * Under per-endpoint security the operation's `__security` comes last, after `...options` as O7
   * places it, so a caller cannot replace it (protocol task 43).
   * The headers are the resource's default headers (`renderResourceHeaders`, M2a task 27), the
   * `Content-Type` `resolveContentTypeMediaType` names, if any (ruling M2-Q46, a `+json` body, F19),
   * the header parameters' entries, then the `Accept` `resolveAcceptMediaType` names, if any, in one
   * object as the reference SDK writes them (AN, `beta/files.ts:87-91`,
   * `typescript-output-observed.md`; erratum 40-R2, evidence CF: two DELETEs checked against a
   * nearby spec).
   *
   * @param method - the method.
   * @param entries - what the params add to the request, from `renderRequestEntries`.
   * @param resourceHeaders - the headers the method's resource sends.
   * @param model - the SDK model, whose client and casing write `__security`.
   * @returns the entries as TypeScript, in that order.
   */
  private listOptionEntries(
    method: IMethodModel,
    entries: IRequestEntries,
    resourceHeaders: readonly IHeaderEntryModel[],
    model: ISdkModel,
  ): string[] {
    const security = this.parts.securityRequirementService.renderRequirement(
      method,
      model.client,
      model.casing,
    );
    const acceptMediaType = resolveAcceptMediaType(method);
    const contentTypeMediaType = resolveContentTypeMediaType(method);
    const headers = [
      ...this.renderResourceHeaders(method, resourceHeaders),
      ...(contentTypeMediaType === null
        ? []
        : [`'Content-Type': ${this.parts.literalTypeService.renderLiteral(contentTypeMediaType)}`]),
      ...entries.headers,
      ...(acceptMediaType === null
        ? []
        : [`Accept: ${this.parts.literalTypeService.renderLiteral(acceptMediaType)}`]),
    ];
    return [
      ...entries.options,
      ...this.renderRequestDefaults(method),
      '...options',
      ...(headers.length === 0
        ? []
        : [`headers: buildHeaders([{ ${headers.join(', ')} }, options?.headers])`]),
      ...(security === null ? [] : [`__security: ${security}`]),
    ];
  }

  /**
   * Writes the method's own request defaults (`default_request_options`, F12 contract 2), as
   * `timeout: 2000` and `maxRetries: 0`, each only when the method sets it. They follow the params
   * entries and precede `...options`, so a per-request option beats the method's value, which beats
   * the client's (ruling M2-Q45).
   *
   * @param method - the method.
   * @returns the entries as TypeScript; empty when the method has no request defaults.
   */
  private renderRequestDefaults(method: IMethodModel): string[] {
    const timeoutMs = method.requestDefaults?.timeoutMs ?? null;
    const maxRetries = method.requestDefaults?.maxRetries ?? null;
    return [
      ...(timeoutMs === null ? [] : [`timeout: ${timeoutMs}`]),
      ...(maxRetries === null ? [] : [`maxRetries: ${maxRetries}`]),
    ];
  }

  /**
   * Writes the resource's default headers, each `'X-Cards': "1"`, leaving out every name the method
   * writes as a key of its own: its `Content-Type`, its `Accept` and each header constant the SDK
   * fills in, matched case-insensitively. The method's own value then wins, and no key is written
   * twice (TS1117). A header parameter the caller sets is a spread that follows, so it wins when
   * given and the resource's value stays when not (UNCONFIRMED).
   *
   * @param method - the method.
   * @param resourceHeaders - the headers the method's resource sends.
   * @returns the entries as TypeScript, in resource order.
   */
  private renderResourceHeaders(
    method: IMethodModel,
    resourceHeaders: readonly IHeaderEntryModel[],
  ): string[] {
    const ownNames = [
      ...(resolveContentTypeMediaType(method) === null ? [] : ['content-type']),
      ...(resolveAcceptMediaType(method) === null ? [] : ['accept']),
      ...method.parameters
        .filter(
          (parameter) =>
            parameter.location === ParameterLocation.header && isParameterFilledBySdk(parameter),
        )
        .map(({ wireName }) => wireName.toLowerCase()),
    ];
    return resourceHeaders
      .filter(({ name }) => !ownNames.includes(name.toLowerCase()))
      .map(
        ({ name, value }) =>
          `${this.parts.typeScriptNamingService.toPropertyKey(name)}: ${JSON.stringify(value)}`,
      );
  }

  /**
   * Writes the positional arguments, each `name: T`. An optional one is `name?: T`, or
   * `name: T | undefined` when a required argument follows it, which `?` would not allow.
   *
   * @param method - the method.
   * @param casing - the SDK model's casing, for the argument names.
   * @param requestScope - a request scope: a model with a params model is written as it.
   * @param isParamsRequired - whether the params argument, which follows them, is required.
   * @returns the arguments, in order.
   */
  private renderPositionalArguments(
    method: IMethodModel,
    casing: ICasingModel,
    requestScope: ITypeScope,
    isParamsRequired: boolean,
  ): string[] {
    const positional = method.parameters.filter(isPositionalArgument);
    return positional.map((parameter, index) => {
      const name = this.parts.typeScriptNamingService.toCamelCase(parameter.name, casing);
      const type = this.parts.typeDeclarationService.renderType(parameter.type, requestScope);
      const isRequiredLater =
        isParamsRequired ||
        positional.slice(index + 1).some((later) => isParameterRequiredInSignature(later));
      if (isParameterRequiredInSignature(parameter)) {
        return `${name}: ${type}`;
      }
      return isRequiredLater ? `${name}: ${type} | undefined` : `${name}?: ${type}`;
    });
  }

  /**
   * Names the page classes paginated methods return (F13): each scheme's name, PascalCased.
   *
   * @param methods - the methods of one file.
   * @param model - the SDK model, whose casing applies.
   * @returns the class names, each once, in method order; empty when none is paginated.
   */
  listPageClassNames(methods: readonly IMethodModel[], model: ISdkModel): string[] {
    const names = methods.flatMap(({ pagination }) =>
      pagination === null
        ? []
        : [this.parts.typeScriptNamingService.toPascalCase(pagination.schemeName, model.casing)],
    );
    return [...new Set(names)];
  }

  /**
   * Writes a paginated method's return type and call (F13): it returns
   * `PagePromise<CardsPage, Card>` (the alias of `CursorPage<Card>`, or the class itself when the item has no alias) and asks the client for the page class, as the reference
   * SDK does: `getAPIList(path, CursorPage<Card>, options)` for a `GET`, else
   * `requestAPIList(CursorPage<Card>, { method, path, ...options })`.
   *
   * @param method - a paginated method.
   * @param path - the written path.
   * @param optionEntries - the entries of the options the HTTP helper is called with, from
   *   `listOptionEntries`.
   * @param model - the SDK model, whose casing names the page class.
   * @returns the return type, then the call, which the caller sends through the client.
   */
  private renderListCall(
    method: IMethodModel,
    path: string,
    optionEntries: readonly string[],
    model: ISdkModel,
  ): [string, string] {
    const { pagination } = method;
    const responseScope = this.parts.typePositionService.buildScope(
      TypePosition.response,
      model.models,
    );
    const itemType =
      pagination === null
        ? 'unknown'
        : this.parts.typeDeclarationService.renderType(pagination.itemType, responseScope);
    const [pageClass] = this.listPageClassNames([method], model);
    const page = `${pageClass ?? ''}<${itemType}>`;
    const itemsPage =
      pagination?.hasPageAlias === true && pagination.itemType.kind === TypeReferenceKind.model
        ? this.parts.typeScriptNamingService.toPageAliasName(pagination.itemType.name, model.casing)
        : page;
    const call =
      method.httpMethod === HttpMethod.get
        ? `getAPIList(${path}, ${page}, ${this.renderRequestOptions(optionEntries)})`
        : `requestAPIList(${page}, { ${[`method: '${method.httpMethod}'`, `path: ${path}`, ...optionEntries].join(', ')} })`;
    return [`PagePromise<${itemsPage}, ${itemType}>`, call];
  }

  /**
   * Writes the call of the client's HTTP helper. An unwrapped response is requested as its envelope
   * and unwrapped with `_thenUnwrap`, as Stainless SDKs do:
   * `this._client.get<{ data: Account }>(path, options)._thenUnwrap((obj) => obj.data)`.
   *
   * @remarks
   * The envelope is typed with the one property the method returns, optional when the envelope does
   * not require it, in which case the method resolves to the property's type or `undefined`.
   */
  private renderRequestCall(
    clientReference: string,
    method: IMethodModel,
    request: string,
    responseScope: ITypeScope,
  ): string {
    const property = method.responseEnvelopeProperty;
    if (property === null) {
      return `${clientReference}.${method.httpMethod}(${request})`;
    }
    const key = this.parts.typeScriptNamingService.toPropertyKey(property);
    const access = key === property ? `obj.${property}` : `obj[${key}]`;
    const optionalMarker = method.isResponseEnvelopePropertyRequired ? '' : '?';
    const envelopeType = `{ ${key}${optionalMarker}: ${this.renderUnwrappedType(method, responseScope)} }`;
    return `${clientReference}.${method.httpMethod}<${envelopeType}>(${request})._thenUnwrap((obj) => ${access})`;
  }

  /**
   * Writes the type the method resolves to: its response type, or `| undefined` beside it when the
   * response is unwrapped from a property the envelope does not require.
   */
  private renderResponseType(method: IMethodModel, responseScope: ITypeScope): string {
    const isOptionalUnwrap =
      method.responseEnvelopeProperty !== null && !method.isResponseEnvelopePropertyRequired;
    const type = this.renderUnwrappedType(method, responseScope);
    return isOptionalUnwrap ? `${type} | undefined` : type;
  }

  /**
   * Writes the response type: its inferred name, which the resource file declares, else the
   * response type itself (a model), else `void`.
   */
  private renderUnwrappedType(method: IMethodModel, responseScope: ITypeScope): string {
    if (method.responseType === null) {
      return 'void';
    }
    return (
      method.responseTypeName ??
      this.parts.typeDeclarationService.renderType(method.responseType, responseScope)
    );
  }

  /**
   * Names the params argument, or returns `null` when there is none: `body` or `query` when every
   * field travels there, else `params`, which the request destructures (a header field always is).
   */
  private resolveParamsArgument(subject: string, method: IMethodModel): string | null {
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
  }

  /**
   * Whether the caller must pass the params argument: one of its fields is required or
   * soft-required, whether the method's own or one of the declared models its body composes.
   */
  private hasRequiredParams(method: IMethodModel, requestScope: ITypeScope): boolean {
    return (
      this.parts.typeDeclarationService.hasRequiredComposedProperty(
        method.paramsComposedModels,
        requestScope,
      ) ||
      method.parameters
        .filter(isParamsField)
        .some((parameter) => isParameterRequiredInSignature(parameter))
    );
  }

  /**
   * Writes the params argument. It defaults to `{}` when none of its fields is required or
   * soft-required, whether the method's own or one of the declared models its body composes.
   *
   * @throws UnwritableSdkModelException as a narrowing guard only: a method with params always has a
   *   params type name (`MethodTypeNamingService.claimParamsTypeName`), so no finding lists it.
   */
  private renderParamsArgument(
    subject: string,
    method: IMethodModel,
    paramsArgument: string,
    requestScope: ITypeScope,
  ): string {
    const { paramsTypeName } = method;
    if (paramsTypeName === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        'non-positional parameters without a params type name',
      );
    }
    return this.hasRequiredParams(method, requestScope)
      ? `${paramsArgument}: ${paramsTypeName}`
      : `${paramsArgument}: ${paramsTypeName} | null | undefined = {}`;
  }
}
