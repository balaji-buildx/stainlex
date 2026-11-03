import {
  HttpMethod,
  type ICasingModel,
  type IDeprecationModel,
  type IMethodModel,
  type ISdkModel,
  ParameterLocation,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { paramsArgumentByLocation } from '../constants/params-argument-names.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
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
 * M0 writes the shapes the SDK model produces by default: positional path parameters, a params
 * object whose fields all travel in the body or all in the query, and JSON request and response
 * bodies. A soft-required parameter is required in the signature, and an unwrapped response is
 * unwrapped from its envelope (F6). Anything else, a positional parameter outside the path and a
 * body that is not an object among them (F19), is listed by `MethodShapeService.listMethodShapes` rather than written
 * approximately, and a target with any is not written.
 */
export class ResourceMethodService {
  /**
   * @param typeScriptNamingService - cases argument and method names.
   * @param typeDeclarationService - writes argument and response types.
   * @param typePositionService - builds the request scope the arguments are written in.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typePositionService: TypePositionService,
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
      paramsArgument === null ? 'options' : `{ ${paramsArgument}, ...options }`;
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
    const path = this.renderPath(method.path, casing);
    const request = `${path}, ${requestOptions}`;
    const [returnType, listCall] =
      method.pagination === null
        ? [`APIPromise<${this.renderResponseType(method, responseScope)}>`, null]
        : this.renderListCall(method, path, paramsArgument, model);
    const call =
      listCall === null
        ? this.renderRequestCall(clientReference, method, request, responseScope)
        : `${clientReference}.${listCall}`;
    return {
      docComment: this.buildDocComment(null, method.deprecation),
      code: [
        `${methodName}(${signature.join(', ')}): ${returnType} {`,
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
   * @param paramsArgument - the params argument's name, or `null` when there is none.
   * @param model - the SDK model, whose casing names the page class.
   * @returns the return type, then the call, which the caller sends through the client.
   */
  private renderListCall(
    method: IMethodModel,
    path: string,
    paramsArgument: string | null,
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
    const fields = paramsArgument === null ? [] : [paramsArgument];
    const call =
      method.httpMethod === HttpMethod.get
        ? `getAPIList(${path}, ${page}, ${fields.length === 0 ? 'options' : `{ ${fields.join(', ')}, ...options }`})`
        : `requestAPIList(${page}, { ${[`method: '${method.httpMethod}'`, `path: ${path}`, ...fields, '...options'].join(', ')} })`;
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
   * Writes the doc comment of a resource class or a method: its description, then `@deprecated`
   * with the message for TypeScript.
   *
   * @param description - the docstring, or `null`.
   * @param deprecation - the deprecation, or `null`.
   * @returns the comment text, or `null` when there is nothing to say. The message is the
   *   `typescript` entry, else the default; a deprecation with neither does not reach TypeScript.
   */
  buildDocComment(
    description: string | null,
    deprecation: IDeprecationModel | null,
  ): string | null {
    const message =
      deprecation?.byTarget.find(({ target }) => target === typescriptTarget)?.message ??
      deprecation?.defaultMessage ??
      null;
    const deprecatedTag = message === null ? null : `@deprecated ${message}`.trimEnd();
    const parts = [description, deprecatedTag].filter((part) => part !== null);
    return parts.length === 0 ? null : parts.join('\n\n');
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
   * Names the params argument after where its fields travel, or returns `null` when there is none.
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
    const [location] = locations;
    const argument = location === undefined ? undefined : paramsArgumentByLocation.get(location);
    if (locations.size > 1 || argument === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `params sent in ${[...locations].join(' and ')}`,
      );
    }
    return argument;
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
    const hasRequiredField =
      this.typeDeclarationService.hasRequiredComposedProperty(
        method.paramsComposedModels,
        requestScope,
      ) ||
      method.parameters.some(
        (parameter) =>
          !parameter.isPositional && this.typeDeclarationService.isRequiredInSignature(parameter),
      );
    return hasRequiredField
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
