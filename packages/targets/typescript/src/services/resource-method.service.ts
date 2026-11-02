import {
  type ICasingModel,
  type IDeprecationModel,
  type IMethodModel,
  isJsonMediaType,
  ParameterLocation,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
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
 * body that is not an object among them (F19), is listed by `listMethodShapes` rather than written
 * approximately, and a target with any is not written.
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
   * @throws UnwritableSdkModelException for params with no argument or type to send them as, which
   *   `listMethodShapes` lists first.
   */
  buildMethodMember(
    ownerPath: string,
    method: IMethodModel,
    casing: ICasingModel,
    clientReference: string,
  ): ITypeScriptMember {
    const subject = `method ${ownerPath}.${method.name}`;
    const positional = method.parameters.filter((parameter) => parameter.isPositional);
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
   * Lists what about one method M0 cannot write: an HTTP verb the client has no helper for, a part
   * the SDK model could not describe (P1, D26), a carried F8 field that would change its output, a
   * body that is not JSON, a body that is not an object, a required constant, a positional
   * parameter outside the path, and params with no argument or type to send them as.
   *
   * @param ownerPath - the dotted resource path, or `client` for a `$client` method.
   * @param method - the method.
   * @returns the shapes, in that order. Its types are listed separately, by the type writer.
   */
  listMethodShapes(ownerPath: string, method: IMethodModel): IUnwritableShape[] {
    const subject = `method ${ownerPath}.${method.name}`;
    const shape: MethodShapeFactory = (kind, reason, specPointer = method.specPointer) =>
      toUnwritableShape(kind, specPointer, `${subject}: ${reason}`);
    return [
      ...(clientHttpHelperMethods.includes(method.httpMethod)
        ? []
        : [shape(UnwritableShapeKind.httpMethod, `HTTP method ${method.httpMethod}`)]),
      ...method.unmodelledShapes.map(({ specPointer }) =>
        shape(
          UnwritableShapeKind.jsonBodyWithoutFields,
          'JSON request body with no named fields (a free-form object, one composing a model or a union, or no schema); M0 sends a body as named fields only',
          specPointer,
        ),
      ),
      ...this.listCarriedFieldShapes(method, shape),
      ...this.listBodyShapes(method, shape),
      ...this.listParameterShapes(method, shape),
    ];
  }

  /**
   * Lists the carried F8 fields of a method that would change its TypeScript output before their
   * owner lands: a parameter whose `default` is sent (F19), a request media type `x-stainless-only`
   * keeps from TypeScript (F8), and a TypeScript naming override (F7). Snippets and examples change
   * nothing here.
   */
  private listCarriedFieldShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
  ): IUnwritableShape[] {
    const sentDefaults = method.parameters.filter(
      ({ isDefaultSent, defaultValue }) => isDefaultSent && defaultValue !== null,
    );
    const excludedMediaTypes = method.requestMediaTypes.filter(
      ({ mediaType, excludedTargets }) =>
        mediaType === method.requestMediaType && excludedTargets.includes(typescriptTarget),
    );
    return [
      ...sentDefaults.map(({ wireName, specPointer }) =>
        shape(
          UnwritableShapeKind.sentDefault,
          `sending the default of ${wireName} (x-stainless-useDefault)`,
          specPointer,
        ),
      ),
      ...excludedMediaTypes.map(({ mediaType }) =>
        shape(
          UnwritableShapeKind.excludedMediaType,
          `x-stainless-only leaves TypeScript out of ${mediaType}, and choosing another media type is not written yet`,
        ),
      ),
      ...(method.namingOverrides.some(({ target }) => target === typescriptTarget)
        ? [
            shape(
              UnwritableShapeKind.namingOverride,
              'an x-stainless-naming override for typescript',
            ),
          ]
        : []),
    ];
  }

  /**
   * Lists a request body or success response that is not JSON, the only body M0 sends and reads,
   * and a body that is not an object, sent as one named parameter (F19).
   *
   * @remarks
   * Without these, a multipart upload would be written with no body parameter and a binary, JSONL
   * or event-stream response typed `void`: code that compiles and cannot work (P1).
   */
  private listBodyShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { requestMediaType, responseMediaType, bodyParameterName } = method;
    return [
      ...(requestMediaType === null || isJsonMediaType(requestMediaType)
        ? []
        : [
            shape(
              UnwritableShapeKind.nonJsonRequestBody,
              `request body sent as ${requestMediaType}`,
            ),
          ]),
      ...(responseMediaType === null || isJsonMediaType(responseMediaType)
        ? []
        : [
            shape(
              UnwritableShapeKind.nonJsonResponse,
              `success response sent as ${responseMediaType}`,
            ),
          ]),
      ...(bodyParameterName === null
        ? []
        : [
            shape(
              UnwritableShapeKind.wholeBodyParameter,
              `request body that is not an object, as parameter '${bodyParameterName}'`,
            ),
          ]),
    ];
  }

  /**
   * Lists the parameters M0 cannot place: a required or soft-required constant, which Stainless
   * fills in for the caller (F7, F19); a positional parameter outside the path; a path parameter
   * in the params object, as a method with two path parameters has (F6); params sent in a header,
   * a cookie or in more than one place; and params with no params type name.
   */
  private listParameterShapes(method: IMethodModel, shape: MethodShapeFactory): IUnwritableShape[] {
    const { parameters } = method;
    const fields = parameters.filter(({ isPositional }) => !isPositional);
    const pathFields = fields.filter(({ location }) => location === ParameterLocation.path);
    const locations = [...new Set(fields.map(({ location }) => location))].filter(
      (location) => location !== ParameterLocation.path,
    );
    const isPlaced =
      locations.length <= 1 &&
      locations.every((location) => paramsArgumentByLocation.has(location));
    return [
      ...parameters
        .filter(
          (parameter) =>
            this.typeDeclarationService.isRequiredInSignature(parameter) &&
            parameter.type.kind === TypeReferenceKind.constant,
        )
        .map(({ wireName, specPointer }) =>
          shape(
            UnwritableShapeKind.requiredConstant,
            `required constant parameter '${wireName}'`,
            specPointer,
          ),
        ),
      ...parameters
        .filter(({ isPositional, location }) => isPositional && location !== ParameterLocation.path)
        .map(({ wireName, location, specPointer }) =>
          shape(
            UnwritableShapeKind.positionalOutsidePath,
            `positional ${location} parameter ${wireName}`,
            specPointer,
          ),
        ),
      ...(pathFields.length === 0
        ? []
        : [
            shape(
              UnwritableShapeKind.nonPositionalPathParameter,
              `path parameter ${pathFields.map(({ wireName }) => wireName).join(', ')} in the params object`,
            ),
          ]),
      ...(isPlaced
        ? []
        : [shape(UnwritableShapeKind.paramsLocation, `params sent in ${locations.join(' and ')}`)]),
      ...(fields.length === 0 || method.paramsTypeName !== null
        ? []
        : [
            shape(
              UnwritableShapeKind.unnamedParams,
              'non-positional parameters without a params type name',
            ),
          ]),
    ];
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
