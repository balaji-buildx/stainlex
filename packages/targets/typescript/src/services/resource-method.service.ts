import {
  HttpMethod,
  type IMethodModel,
  isParameterFilledBySdk,
  isParameterRequiredInSignature,
  type ISdkModel,
  ParameterLocation,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import {
  mixedParamsArgument,
  paramsArgumentByLocation,
} from '../constants/params-argument-names.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';

/**
 * Writes one SDK method as a method of its resource class:
 * `retrieve(accountID: string, options?: RequestOptions): APIPromise<Account>`.
 *
 * @remarks
 * Positional parameters come first, camelCased, then the params object, then the per-call
 * `RequestOptions` (F21, idioms). Path parameters are percent-encoded into the path.
 *
 * The params argument is named `body` or `query` when all its fields travel there, and `params`
 * when they travel in more than one place or any of them builds the path (a method with two path
 * parameters has only the last one positional, F6). A `params` argument is destructured first:
 * path fields build the path, query fields go in `query` and the rest is the `body`, as the
 * reference SDK writes it (`const { include, ...body } = params`).
 *
 * A soft-required parameter is required in the signature, and an unwrapped response is unwrapped
 * from its envelope (F6). Anything else, a positional parameter outside the path, a header or cookie
 * parameter and a body that is not an object among them (F19), is listed by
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
    const requestScope = this.parts.typePositionService.buildScope(
      TypePosition.request,
      model.models,
    );
    const responseScope = this.parts.typePositionService.buildScope(
      TypePosition.response,
      model.models,
    );
    const subject = `method ${ownerPath}.${method.name}`;
    const positional = method.parameters.filter(
      (parameter) => parameter.isPositional && !isParameterFilledBySdk(parameter),
    );
    const paramsArgument = this.resolveParamsArgument(subject, method);
    const [statements, entries] = this.parts.requestEntryService.renderRequestEntries(
      method,
      paramsArgument,
      { casing, requestScope, isParamsRequired: this.hasRequiredParams(method, requestScope) },
    );
    const signature = [
      ...positional.map(
        (parameter) =>
          `${this.parts.typeScriptNamingService.toCamelCase(parameter.wireName, casing)}: ${this.parts.typeDeclarationService.renderType(parameter.type, requestScope)}`,
      ),
      ...(paramsArgument === null
        ? []
        : [this.renderParamsArgument(subject, method, paramsArgument, requestScope)]),
      'options?: RequestOptions',
    ];
    const requestOptions =
      entries.length === 0 ? 'options' : `{ ${[...entries, '...options'].join(', ')} }`;
    const methodName = this.parts.typeScriptNamingService.toCamelCase(method.name, casing);
    const path = this.parts.requestEntryService.renderPath(method, casing, requestScope);
    const request = `${path}, ${requestOptions}`;
    const [returnType, listCall] =
      method.pagination === null
        ? [`APIPromise<${this.renderResponseType(method, responseScope)}>`, null]
        : this.renderListCall(method, path, entries, model);
    const call =
      listCall === null
        ? this.renderRequestCall(clientReference, method, request, responseScope)
        : `${clientReference}.${listCall}`;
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
   * `PagePromise<CursorPage<Card>, Card>` and asks the client for the page class, as the reference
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
    entries: readonly string[],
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
    const call =
      method.httpMethod === HttpMethod.get
        ? `getAPIList(${path}, ${page}, ${entries.length === 0 ? 'options' : `{ ${[...entries, '...options'].join(', ')} }`})`
        : `requestAPIList(${page}, { ${[`method: '${method.httpMethod}'`, `path: ${path}`, ...entries, '...options'].join(', ')} })`;
    return [`PagePromise<${page}, ${itemType}>`, call];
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
   * field travels there, else `params`, which the request destructures.
   */
  private resolveParamsArgument(subject: string, method: IMethodModel): string | null {
    const locations = this.parts.typeDeclarationService.listParamsLocations(
      method.parameters,
      method.paramsComposedModels,
    );
    const [location] = locations;
    if (location === undefined) {
      return null;
    }
    const unplaced = locations.filter(
      (candidate) =>
        candidate !== ParameterLocation.path && !paramsArgumentByLocation.has(candidate),
    );
    const argument = this.parts.typeDeclarationService.isParamsDestructured(locations)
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
      this.parts.typeDeclarationService
        .listParamsFields(method.parameters)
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
