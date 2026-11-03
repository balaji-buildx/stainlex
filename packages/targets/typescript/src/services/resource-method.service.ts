import {
  HttpMethod,
  type ICasingModel,
  type IMethodModel,
  type IParameterModel,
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
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** A `{name}` segment of a path template. */
const pathParameterPattern = /\{([^}]+)\}/g;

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
   * @param typeScriptNamingService - cases argument and method names.
   * @param typeDeclarationService - writes argument and response types.
   * @param typePositionService - builds the request scope the arguments are written in.
   * @param sourceFileRendererService - writes the method's doc comment.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typePositionService: TypePositionService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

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
    const requestScope = this.typePositionService.buildScope(TypePosition.request, model.models);
    const responseScope = this.typePositionService.buildScope(TypePosition.response, model.models);
    const subject = `method ${ownerPath}.${method.name}`;
    const positional = method.parameters.filter((parameter) => parameter.isPositional);
    const paramsArgument = this.resolveParamsArgument(subject, method);
    const [statements, entries] = this.renderRequestEntries(
      method,
      paramsArgument,
      casing,
      requestScope,
    );
    const signature = [
      ...positional.map(
        (parameter) =>
          `${this.typeScriptNamingService.toCamelCase(parameter.wireName, casing)}: ${this.typeDeclarationService.renderType(parameter.type, requestScope)}`,
      ),
      ...(paramsArgument === null
        ? []
        : [this.renderParamsArgument(subject, method, paramsArgument, requestScope)]),
      'options?: RequestOptions',
    ];
    const requestOptions =
      entries.length === 0 ? 'options' : `{ ${[...entries, '...options'].join(', ')} }`;
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
    const path = this.renderPath(method.path, casing);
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
      docComment: this.sourceFileRendererService.buildDocComment(null, method.deprecation),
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
        : [this.typeScriptNamingService.toPascalCase(pagination.schemeName, model.casing)],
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
    const responseScope = this.typePositionService.buildScope(TypePosition.response, model.models);
    const itemType =
      pagination === null
        ? 'unknown'
        : this.typeDeclarationService.renderType(pagination.itemType, responseScope);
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
    const key = this.typeScriptNamingService.toPropertyKey(property);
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
      this.typeDeclarationService.renderType(method.responseType, responseScope)
    );
  }

  /**
   * Names the params argument, or returns `null` when there is none: `body` or `query` when every
   * field travels there, else `params`, which the request destructures.
   */
  private resolveParamsArgument(subject: string, method: IMethodModel): string | null {
    const locations = new Set([
      ...method.parameters
        .filter((parameter) => !parameter.isPositional)
        .map((parameter) => parameter.location),
      ...(method.paramsComposedModels.length > 0 ? [ParameterLocation.body] : []),
    ]);
    if (locations.size === 0) {
      return null;
    }
    const unplaced = [...locations].filter(
      (location) => location !== ParameterLocation.path && !paramsArgumentByLocation.has(location),
    );
    const [location] = [...locations];
    const isOnePlace =
      locations.size === 1 && location !== undefined && location !== ParameterLocation.path;
    const argument = isOnePlace ? paramsArgumentByLocation.get(location) : mixedParamsArgument;
    if (unplaced.length > 0 || argument === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `params sent in ${[...locations].join(' and ')}`,
      );
    }
    return argument;
  }

  /**
   * Writes how the params argument reaches the request: the statements that destructure a `params`
   * argument, and the request options it adds. Path fields build the path, so they are only
   * destructured; with a body the query fields go in `query` and the rest is the `body`; without
   * one the rest is the `query`.
   *
   * @param method - the method.
   * @param paramsArgument - the params argument's name, or `null` when there is none.
   * @param casing - the casing of the local names the path uses.
   * @param requestScope - the scope that says whether the params argument is required.
   * @returns the statements, then the options, in order, without `...options`.
   */
  private renderRequestEntries(
    method: IMethodModel,
    paramsArgument: string | null,
    casing: ICasingModel,
    requestScope: ITypeScope,
  ): [string[], string[]] {
    if (paramsArgument !== mixedParamsArgument) {
      return [[], paramsArgument === null ? [] : [paramsArgument]];
    }
    const fields = method.parameters.filter((parameter) => !parameter.isPositional);
    const pathBindings = this.renderBindings(fields, ParameterLocation.path, casing);
    const queryBindings = this.renderBindings(fields, ParameterLocation.query, casing);
    const hasBody =
      method.paramsComposedModels.length > 0 ||
      fields.some(({ location }) => location === ParameterLocation.body);
    const source = this.hasRequiredParams(method, requestScope) ? 'params' : 'params ?? {}';
    const destructure = (names: readonly string[]): string[] => [
      `const { ${names.join(', ')} } = ${source};`,
    ];
    if (hasBody) {
      const queryEntries =
        queryBindings.length === 0 ? [] : [`query: { ${queryBindings.join(', ')} }`];
      return [
        destructure([...pathBindings, ...queryBindings, '...body']),
        [...queryEntries, 'body'],
      ];
    }
    return queryBindings.length === 0
      ? [destructure(pathBindings), []]
      : [destructure([...pathBindings, '...query']), ['query']];
  }

  /**
   * Writes the destructuring bindings of the fields that travel in one place: the property key,
   * renamed to the camelCased local the path uses when the two differ (`account_id: accountID`).
   */
  private renderBindings(
    fields: readonly IParameterModel[],
    location: ParameterLocation,
    casing: ICasingModel,
  ): string[] {
    return fields
      .filter((parameter) => parameter.location === location)
      .map(({ wireName }) => {
        const key = this.typeScriptNamingService.toPropertyKey(wireName);
        const name = this.typeScriptNamingService.toCamelCase(wireName, casing);
        return key === name ? key : `${key}: ${name}`;
      });
  }

  /**
   * Whether the caller must pass the params argument: one of its fields is required or
   * soft-required, whether the method's own or one of the declared models its body composes.
   */
  private hasRequiredParams(method: IMethodModel, requestScope: ITypeScope): boolean {
    return (
      this.typeDeclarationService.hasRequiredComposedProperty(
        method.paramsComposedModels,
        requestScope,
      ) ||
      method.parameters.some(
        (parameter) =>
          !parameter.isPositional && this.typeDeclarationService.isRequiredInSignature(parameter),
      )
    );
  }

  /**
   * Writes the params argument. It defaults to `{}` when none of its fields is required or
   * soft-required, whether the method's own or one of the declared models its body composes.
   *
   * @throws UnwritableSdkModelException when the method has params but the SDK model names no params
   *   type for them, because there is no type to declare the argument as.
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

  /**
   * Writes the path: a string literal, or a template that percent-encodes each path parameter.
   */
  private renderPath(path: string, casing: ICasingModel): string {
    if (!path.includes('{')) {
      return JSON.stringify(path);
    }
    const template = path.replace(
      pathParameterPattern,
      (_segment, wireName: string) =>
        `\${encodeURIComponent(${this.typeScriptNamingService.toCamelCase(wireName, casing)})}`,
    );
    return `\`${template}\``;
  }
}
