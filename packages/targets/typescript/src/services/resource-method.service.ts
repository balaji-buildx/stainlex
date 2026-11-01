import {
  type ICasingModel,
  type IDeprecationModel,
  type IMethodModel,
  type IParameterModel,
  type IUnmodelledShape,
  jsonMediaType,
  ParameterLocation,
  TypeReferenceKind,
  UnmodelledShapeKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The params argument's name, by where its fields travel, as Stainless SDKs name it. */
const paramsArgumentByLocation: ReadonlyMap<ParameterLocation, string> = new Map([
  [ParameterLocation.body, 'body'],
  [ParameterLocation.query, 'query'],
]);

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
 * body that is not an object among them (F19), raises `UnwritableSdkModelException` rather than
 * being written approximately.
 */
export class ResourceMethodService {
  /**
   * @param typeScriptNamingService - cases argument and method names.
   * @param typeDeclarationService - writes argument and response types.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
  ) {}

  /**
   * Builds the class member for one method.
   *
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method, for error
   *   messages.
   * @param method - the method.
   * @param casing - the SDK model's casing, for the method and argument names.
   * @param clientReference - how the method reaches the client's HTTP helpers: `this._client` in a
   *   resource class, `this` in the client class itself.
   * @returns the member. Its doc comment is the `@deprecated` tag, or none: the SDK model carries
   *   no method description yet. An alias is written as a whole method of its own name, calling the
   *   same endpoint with the same types as its target (UNCONFIRMED, D38: how Stainless's TypeScript
   *   writes an alias is not documented).
   * @throws UnwritableSdkModelException for a shape M0 does not write.
   */
  buildMethodMember(
    ownerPath: string,
    method: IMethodModel,
    casing: ICasingModel,
    clientReference: string,
  ): ITypeScriptMember {
    const subject = `method ${ownerPath}.${method.name}`;
    if (!clientHttpHelperMethods.includes(method.httpMethod)) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `HTTP method ${method.httpMethod}`,
      );
    }
    this.assertModelled(subject, method);
    this.assertJsonBodies(subject, method);
    this.assertObjectBody(subject, method);
    this.assertNoRequiredConstant(subject, method.parameters);
    const positional = method.parameters.filter((parameter) => parameter.isPositional);
    this.assertPositionalAreInPath(subject, positional);
    const paramsArgument = this.resolveParamsArgument(subject, method);
    const signature = [
      ...positional.map(
        (parameter) =>
          `${this.typeScriptNamingService.toCamelCase(parameter.wireName, casing)}: ${this.typeDeclarationService.renderType(parameter.type)}`,
      ),
      ...(paramsArgument === null
        ? []
        : [this.renderParamsArgument(subject, method, paramsArgument)]),
      'options?: RequestOptions',
    ];
    const requestOptions =
      paramsArgument === null ? 'options' : `{ ${paramsArgument}, ...options }`;
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
    const request = `${this.renderPath(method.path, casing)}, ${requestOptions}`;
    return {
      docComment: this.buildDocComment(null, method.deprecation),
      code: [
        `${methodName}(${signature.join(', ')}): APIPromise<${this.renderResponseType(method)}> {`,
        `return ${this.renderRequestCall(clientReference, method, request)};`,
        '}',
      ].join('\n'),
    };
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
  ): string {
    const property = method.responseEnvelopeProperty;
    if (property === null) {
      return `${clientReference}.${method.httpMethod}(${request})`;
    }
    const key = this.typeScriptNamingService.toPropertyKey(property);
    const access = key === property ? `obj.${property}` : `obj[${key}]`;
    const optionalMarker = method.isResponseEnvelopePropertyRequired ? '' : '?';
    const envelopeType = `{ ${key}${optionalMarker}: ${this.renderUnwrappedType(method)} }`;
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
  private renderResponseType(method: IMethodModel): string {
    const isOptionalUnwrap =
      method.responseEnvelopeProperty !== null && !method.isResponseEnvelopePropertyRequired;
    const type = this.renderUnwrappedType(method);
    return isOptionalUnwrap ? `${type} | undefined` : type;
  }

  /**
   * Writes the response type: its inferred name, which the resource file declares, else the
   * response type itself (a model), else `void`.
   */
  private renderUnwrappedType(method: IMethodModel): string {
    if (method.responseType === null) {
      return 'void';
    }
    return method.responseTypeName ?? this.typeDeclarationService.renderType(method.responseType);
  }

  /**
   * Rejects a method with a part the SDK model could not describe, which would otherwise be written
   * as if it were absent (P1, D26), or with a carried F8 field this writer cannot write yet.
   */
  private assertModelled(subject: string, method: IMethodModel): void {
    const [shape] = method.unmodelledShapes;
    if (shape !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        this.describeUnmodelledShape(shape),
      );
    }
    this.assertCarriedFieldsUnwritten(subject, method);
  }

  /**
   * Rejects a method whose carried F8 fields would change its TypeScript output before their owner
   * lands: a parameter whose `default` is sent (F19), a request media type `x-stainless-only` keeps
   * from TypeScript (F8), and a TypeScript naming override (F7). Snippets and examples change
   * nothing here.
   */
  private assertCarriedFieldsUnwritten(subject: string, method: IMethodModel): void {
    const reason = this.findUnwrittenCarriedField(method);
    if (reason !== null) {
      throw new UnwritableSdkModelException(typescriptTarget, subject, reason);
    }
  }

  /**
   * Finds the first carried F8 field of a method that would change its TypeScript output.
   *
   * @returns why the method cannot be written yet, or `null` when no such field is set.
   */
  private findUnwrittenCarriedField(method: IMethodModel): string | null {
    const sentDefault = method.parameters.find(
      ({ isDefaultSent, defaultValue }) => isDefaultSent && defaultValue !== null,
    );
    if (sentDefault !== undefined) {
      return `sending the default of ${sentDefault.wireName} (x-stainless-useDefault) is written from F19 (M1b)`;
    }
    const excludedMediaType = method.requestMediaTypes.find(
      ({ mediaType, excludedTargets }) =>
        mediaType === method.requestMediaType && excludedTargets.includes(typescriptTarget),
    );
    if (excludedMediaType !== undefined) {
      return `x-stainless-only leaves TypeScript out of ${excludedMediaType.mediaType}, and choosing another media type is not written yet (F8)`;
    }
    if (method.namingOverrides.some(({ target }) => target === typescriptTarget)) {
      return 'an x-stainless-naming override for typescript is written from F7 (M1b)';
    }
    return null;
  }

  /**
   * Says what about an unmodelled part M0 cannot write.
   */
  private describeUnmodelledShape(shape: IUnmodelledShape): string {
    const reference = `'${shape.reference ?? ''}'`;
    switch (shape.kind) {
      case UnmodelledShapeKind.requestBodyReference:
        return `request body written as a $ref to ${reference}; M0 reads inline request bodies only`;
      case UnmodelledShapeKind.responseReference:
        return `success response written as a $ref to ${reference}; M0 reads inline responses only`;
      case UnmodelledShapeKind.parameterReference:
        return `parameter written as a $ref to ${reference}; M0 reads inline parameters only`;
      case UnmodelledShapeKind.jsonBodyWithoutFields:
        return 'JSON request body with no named fields (a free-form object, or one composing a model or a union); M0 sends a body as named fields only';
    }
  }

  /**
   * Rejects a required or soft-required parameter whose type is a constant: Stainless fills it in
   * for the caller (F7, F19), which M1a's writer does not do yet, and asking the caller for a value
   * that can only be one thing is not the SDK Stainless writes.
   */
  private assertNoRequiredConstant(subject: string, parameters: readonly IParameterModel[]): void {
    const constant = parameters.find(
      (parameter) =>
        this.typeDeclarationService.isRequiredInSignature(parameter) &&
        parameter.type.kind === TypeReferenceKind.constant,
    );
    if (constant !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `required constant parameter '${constant.wireName}'; filling constants in is written from F19`,
      );
    }
  }

  /**
   * Rejects a request body or success response that is not JSON, the only body M0 sends and reads.
   *
   * @remarks
   * Without this, a multipart upload would be written with no body parameter and a binary, JSONL or
   * event-stream response typed `void`: code that compiles and cannot work (P1). Checked before the
   * parameters, so the reason names the body even when the method has other unwritable shapes.
   */
  private assertJsonBodies(subject: string, method: IMethodModel): void {
    const { requestMediaType, responseMediaType } = method;
    if (requestMediaType !== null && requestMediaType !== jsonMediaType) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `request body sent as ${requestMediaType}; M0 writes ${jsonMediaType} bodies only`,
      );
    }
    if (responseMediaType !== null && responseMediaType !== jsonMediaType) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `success response sent as ${responseMediaType}; M0 reads ${jsonMediaType} responses only`,
      );
    }
  }

  /**
   * Rejects a request body that is not an object, sent as one named parameter, which is written
   * from F19.
   */
  private assertObjectBody(subject: string, method: IMethodModel): void {
    if (method.bodyParameterName !== null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `request body that is not an object, as parameter '${method.bodyParameterName}'; sending a whole body as one parameter is written from F19`,
      );
    }
  }

  /**
   * Rejects a positional parameter that is not in the path, the only place M0 can send one.
   */
  private assertPositionalAreInPath(subject: string, positional: readonly IParameterModel[]): void {
    const misplaced = positional.find((parameter) => parameter.location !== ParameterLocation.path);
    if (misplaced !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `positional ${misplaced.location} parameter ${misplaced.wireName}`,
      );
    }
  }

  /**
   * Names the params argument after where its fields travel, or returns `null` when there is none.
   */
  private resolveParamsArgument(subject: string, method: IMethodModel): string | null {
    const locations = new Set(
      method.parameters
        .filter((parameter) => !parameter.isPositional)
        .map((parameter) => parameter.location),
    );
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
   * soft-required.
   *
   * @throws UnwritableSdkModelException when the method has params but the SDK model names no params
   *   type for them, because there is no type to declare the argument as.
   */
  private renderParamsArgument(
    subject: string,
    method: IMethodModel,
    paramsArgument: string,
  ): string {
    const { paramsTypeName } = method;
    if (paramsTypeName === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        'non-positional parameters without a params type name',
      );
    }
    const hasRequiredField = method.parameters.some(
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
