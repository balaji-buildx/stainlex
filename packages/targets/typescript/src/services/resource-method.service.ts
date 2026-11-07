import {
  HttpMethod,
  type ICasingModel,
  type IMethodModel,
  type ISdkModel,
  isParameterRequiredInSignature,
  isParamsField,
  isPositionalArgument,
  RequestEncoding,
  ResponseKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import {
  renderParamsArgument,
  resolveParamsArgument,
} from '../constants/params-argument.constant.js';
import { resolveAcceptMediaType } from '../constants/accept-media-type.constant.js';
import { resolveContentTypeMediaType } from '../constants/content-type-media-type.constant.js';
import {
  findWrittenStreaming,
  resolveSplitParamsBase,
} from '../constants/streaming-method.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IMethodArguments } from '../interfaces/i-method-arguments.js';
import type { IPlainCallSource } from '../interfaces/i-plain-call-source.js';
import type { IRequestEntries } from '../interfaces/i-request-entries.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { IStreamingCall } from '../interfaces/i-streaming-call.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';

/**
 * What a method resolves to for a success response that is not JSON (F15, AN-M2b 9): the unread
 * `Response` of a binary body, the text of a text body. An event stream or JSON Lines response is
 * the unread `Response` too when its streaming skips TypeScript (MB-2); a written stream's type is
 * `StreamingMethodService`'s.
 */
const typeByResponseKind: ReadonlyMap<ResponseKind, string> = new Map([
  [ResponseKind.binary, 'Response'],
  [ResponseKind.text, 'string'],
  [ResponseKind.sse, 'Response'],
  [ResponseKind.jsonl, 'Response'],
]);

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
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method, for error
   *   messages.
   * @param method - the method.
   * @param model - the SDK model, whose casing words the method and argument names and whose models
   *   say whether a composed body requires a field.
   * @param clientReference - how the method reaches the client's HTTP helpers: `this._client` in a
   *   resource class, `this` in the client class itself.
   * @returns the member. Its doc comment is the `@deprecated` tag, or none: the SDK model carries
   *   no method description yet. An alias is written as a whole method of its own name, calling the
   *   same endpoint with the same types as its target (UNCONFIRMED, D38: how Stainless's TypeScript
   *   writes an alias is not documented).
   * @throws UnwritableSdkModelException for params with no argument or type to send them as, which
   *   `MethodShapeService.listMethodShapes` lists first.
   */
  buildMethodMember(
    ownerPath: string,
    method: IMethodModel,
    model: ISdkModel,
    clientReference: string,
  ): ITypeScriptMember {
    const { casing } = model;
    const { typePositionService, requestEntryService, streamingMethodService } = this.parts;
    const requestScope = typePositionService.buildScope(TypePosition.request, model.models);
    const responseScope = typePositionService.buildScope(TypePosition.response, model.models);
    const subject = `method ${ownerPath}.${method.name}`;
    const streaming = findWrittenStreaming(method);
    const { paramsArgument, statements, entries, signature } = this.renderArguments(
      subject,
      method,
      casing,
      requestScope,
    );
    const requestOptions = this.wrapUpload(
      method,
      this.renderRequestOptions(method, entries, paramsArgument),
      clientReference,
    );
    const methodName = this.parts.typeScriptNamingService.toCamelCase(method.name, casing);
    const path = requestEntryService.renderPath(method, casing, requestScope);
    const request = `${path}, ${requestOptions}`;
    const { overloads, returnType, call } =
      streaming === null
        ? this.renderPlainCall(method, model, clientReference, { path, request, entries })
        : streamingMethodService.renderStreamingCall({
            streaming,
            methodName,
            signature,
            paramsArgument,
            responseType: this.renderResponseType(method, responseScope),
            call: `${clientReference}.${method.httpMethod}(${request})`,
            responseScope,
          });
    return {
      docComment: this.parts.sourceFileRendererService.buildDocComment(null, method.deprecation),
      code: [
        ...overloads,
        `${methodName}(${signature.join(', ')}): ${returnType} {`,
        ...statements,
        `return ${call};`,
        '}',
      ].join('\n'),
    };
  }

  /**
   * Writes a method's arguments and the statements that place its params: the positional arguments,
   * then the params argument, typed as its params type or a dual-mode stream's split union (F14),
   * then `options?: RequestOptions`.
   *
   * @param subject - the method, for error messages.
   * @param method - the method.
   * @param casing - the SDK model's casing, for the argument names.
   * @param requestScope - a request scope.
   * @returns the params argument's name, the statements, the request entries and the signature. A
   *   dual-mode method's params argument is always required: its streaming params require the
   *   discriminator.
   */
  private renderArguments(
    subject: string,
    method: IMethodModel,
    casing: ICasingModel,
    requestScope: ITypeScope,
  ): IMethodArguments {
    const splitParamsBase = resolveSplitParamsBase(method);
    const paramsArgument = resolveParamsArgument(subject, method);
    const isParamsRequired =
      splitParamsBase !== null || this.hasRequiredParams(method, requestScope);
    const [statements, entries] = this.parts.requestEntryService.renderRequestEntries(
      method,
      paramsArgument,
      { casing, requestScope, isParamsRequired },
    );
    const signature = [
      ...this.renderPositionalArguments(method, casing, requestScope, isParamsRequired),
      ...(paramsArgument === null
        ? []
        : [
            renderParamsArgument(
              subject,
              splitParamsBase ?? method.paramsTypeName,
              paramsArgument,
              isParamsRequired,
            ),
          ]),
      'options?: RequestOptions',
    ];
    return { paramsArgument, statements, entries, signature };
  }

  /**
   * Writes the return type and call of a method that does not stream: `APIPromise<R>` over the
   * client's HTTP helper (`renderRequestCall`), or a paginated method's page (`renderListCall`).
   *
   * @param method - the method.
   * @param model - the SDK model, whose casing names a page class.
   * @param clientReference - how the method reaches the client: `this._client` or `this`.
   * @param request - the written path, the path and options the helper is called with, and the
   *   request options the params add.
   * @returns the call parts, with no overloads.
   */
  private renderPlainCall(
    method: IMethodModel,
    model: ISdkModel,
    clientReference: string,
    { path, request, entries }: IPlainCallSource,
  ): IStreamingCall {
    const responseScope = this.parts.typePositionService.buildScope(
      TypePosition.response,
      model.models,
    );
    if (method.pagination !== null) {
      const [returnType, listCall] = this.renderListCall(method, path, entries, model);
      return { overloads: [], returnType, call: `${clientReference}.${listCall}` };
    }
    return {
      overloads: [],
      returnType: `APIPromise<${this.renderResponseType(method, responseScope)}>`,
      call: this.renderRequestCall(clientReference, method, request, responseScope),
    };
  }

  /**
   * Wraps a multipart method's options in the runtime's `multipartFormRequestOptions`, which turns
   * the `body` into `FormData` (F15), as the reference SDK writes an upload (AN-M2b 9):
   * `multipartFormRequestOptions({ body, ...options }, this._client)`. Any other method's options
   * are returned as they are.
   *
   * @param method - the method.
   * @param requestOptions - the options, from `renderRequestOptions`.
   * @param clientReference - how the method reaches the client: `this._client` or `this`.
   * @returns the options the HTTP helper is called with, as TypeScript.
   */
  private wrapUpload(
    method: IMethodModel,
    requestOptions: string,
    clientReference: string,
  ): string {
    if (method.requestEncoding !== RequestEncoding.multipart) {
      return requestOptions;
    }
    const options = requestOptions === 'options' ? '{ ...options }' : requestOptions;
    return `multipartFormRequestOptions(${options}, ${clientReference})`;
  }

  /**
   * Writes the options the HTTP helper is called with: the caller's `options` alone, or an object
   * of the entries `listOptionEntries` lists.
   *
   * @param method - the method.
   * @param entries - the request options the params add, from `renderRequestEntries`.
   * @param paramsArgument - the params argument's name, which a dual-mode stream reads its
   *   discriminator from; `null` when there is none.
   * @returns the options as TypeScript.
   */
  private renderRequestOptions(
    method: IMethodModel,
    entries: IRequestEntries,
    paramsArgument: string | null,
  ): string {
    const optionEntries = this.listOptionEntries(method, entries, paramsArgument);
    return optionEntries.length === 1 ? 'options' : `{ ${optionEntries.join(', ')} }`;
  }

  /**
   * Lists the entries of the options the HTTP helper is called with: the request options, the
   * spread options and, when there is a header to send, one `headers` entry that merges them under
   * the caller's own headers with `buildHeaders`, so `options.headers` overrides a header parameter.
   * The headers are the `Content-Type` `resolveContentTypeMediaType` names, if any (ruling M2-Q46,
   * a `+json` body, F19), the header parameters' entries, then the `Accept` `resolveAcceptMediaType`
   * names, if any, in one object as the reference SDK writes them (AN, `beta/files.ts:87-91`,
   * `typescript-output-observed.md`; erratum 40-R2, evidence CF: two DELETEs checked against a
   * nearby spec). The entries that say how the response is read come last
   * (`StreamingMethodService.listReadEntries`): `__binaryResponse: true` for a binary response, so
   * the runtime hands back the unread `Response` (F15, AN-M2b 9), and `stream` for a stream (F14).
   *
   * @param method - the method.
   * @param entries - what the params add to the request, from `renderRequestEntries`.
   * @param paramsArgument - the params argument's name, or `null`.
   * @returns the entries as TypeScript, in that order.
   */
  private listOptionEntries(
    method: IMethodModel,
    entries: IRequestEntries,
    paramsArgument: string | null,
  ): string[] {
    const acceptMediaType = resolveAcceptMediaType(method);
    const contentTypeMediaType = resolveContentTypeMediaType(method);
    const headers = [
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
      '...options',
      ...(headers.length === 0
        ? []
        : [`headers: buildHeaders([{ ${headers.join(', ')} }, options?.headers])`]),
      ...this.parts.streamingMethodService.listReadEntries(method, paramsArgument),
    ];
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
   * @param entries - the request options the params add, from `renderRequestEntries`.
   * @param model - the SDK model, whose casing names the page class.
   * @returns the return type, then the call, which the caller sends through the client.
   */
  private renderListCall(
    method: IMethodModel,
    path: string,
    entries: IRequestEntries,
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
        ? `getAPIList(${path}, ${page}, ${this.renderRequestOptions(method, entries, null)})`
        : `requestAPIList(${page}, { ${[`method: '${method.httpMethod}'`, `path: ${path}`, ...this.listOptionEntries(method, entries, null)].join(', ')} })`;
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
   * Writes the response type: the unread `Response` of a binary response and the `string` of a text
   * one (F15), else its inferred name, which the resource file declares, else the response type
   * itself (a model), else `void`.
   */
  private renderUnwrappedType(method: IMethodModel, responseScope: ITypeScope): string {
    const bodyType = typeByResponseKind.get(method.responseKind);
    if (bodyType !== undefined) {
      return bodyType;
    }
    if (method.responseType === null) {
      return 'void';
    }
    return (
      method.responseTypeName ??
      this.parts.typeDeclarationService.renderType(method.responseType, responseScope)
    );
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
}
