import {
  HttpMethod,
  type IMethodModel,
  type IParameterModel,
  ParameterLocation,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The HTTP methods the generated client has a helper for: `this._client.get(…)` and so on. */
const clientHelperByHttpMethod: ReadonlyMap<HttpMethod, string> = new Map([
  [HttpMethod.get, 'get'],
  [HttpMethod.post, 'post'],
  [HttpMethod.put, 'put'],
  [HttpMethod.patch, 'patch'],
  [HttpMethod.delete, 'delete'],
]);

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
 * M0 writes the shapes the SDK model produces by default: positional path parameters, and a params
 * object whose fields all travel in the body or all in the query. Anything else raises
 * `UnwritableSdkModelException` rather than being written approximately.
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
   * @param resourceName - the snake_case resource name, for error messages.
   * @param method - the method.
   * @returns the member, with no doc comment: the SDK model carries no method description yet.
   * @throws UnwritableSdkModelException for a shape M0 does not write.
   */
  buildMethodMember(resourceName: string, method: IMethodModel): ITypeScriptMember {
    const subject = `method ${resourceName}.${method.name}`;
    const clientHelper = clientHelperByHttpMethod.get(method.httpMethod);
    if (clientHelper === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `HTTP method ${method.httpMethod}`,
      );
    }
    const positional = method.parameters.filter((parameter) => parameter.isPositional);
    this.assertPositionalAreInPath(subject, positional);
    const paramsArgument = this.resolveParamsArgument(subject, method);
    const signature = [
      ...positional.map(
        (parameter) =>
          `${this.typeScriptNamingService.toCamelCase(parameter.wireName)}: ${this.typeDeclarationService.renderType(parameter.type)}`,
      ),
      ...(paramsArgument === null
        ? []
        : [this.renderParamsArgument(subject, method, paramsArgument)]),
      'options?: RequestOptions',
    ];
    const requestOptions =
      paramsArgument === null ? 'options' : `{ ${paramsArgument}, ...options }`;
    const responseType =
      method.responseType === null
        ? 'void'
        : this.typeDeclarationService.renderType(method.responseType);
    const methodName = this.typeScriptNamingService.toCamelCase(method.name);
    return {
      docComment: null,
      code: [
        `${methodName}(${signature.join(', ')}): APIPromise<${responseType}> {`,
        `return this._client.${clientHelper}(${this.renderPath(method.path)}, ${requestOptions});`,
        '}',
      ].join('\n'),
    };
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
   * Writes the params argument. It defaults to `{}` when none of its fields is required.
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
      (parameter) => !parameter.isPositional && parameter.isRequired,
    );
    return hasRequiredField
      ? `${paramsArgument}: ${paramsTypeName}`
      : `${paramsArgument}: ${paramsTypeName} | null | undefined = {}`;
  }

  /**
   * Writes the path: a string literal, or a template that percent-encodes each path parameter.
   */
  private renderPath(path: string): string {
    if (!path.includes('{')) {
      return JSON.stringify(path);
    }
    const template = path.replace(
      pathParameterPattern,
      (_segment, wireName: string) =>
        `\${encodeURIComponent(${this.typeScriptNamingService.toCamelCase(wireName)})}`,
    );
    return `\`${template}\``;
  }
}
