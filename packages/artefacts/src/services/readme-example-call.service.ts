import type { IReadmeExampleRequestConfig, ReadmeExampleParamValue } from '@stainlex/config';
import type { IMethodModel, IParameterModel, IResourceModel, ISdkModel } from '@stainlex/sdk-model';
import { type TypeScriptNamingService, typescriptTarget } from '@stainlex/target-typescript';

import { defaultExampleKeyPath, exampleClientName } from '../constants/readme-example.constant.js';
import { InvalidReadmeExampleException } from '../exceptions/invalid-readme-example.exception.js';
import type { IExampleMethodMatch } from '../interfaces/i-example-method-match.js';
import type { IReadmeExampleCall } from '../interfaces/i-readme-example-call.js';

/** An example request's endpoint: a verb, whitespace, then the path template. */
const endpointPattern = /^(\S+)\s+(\S+)$/;

/** An example request's params, by wire name. */
type ExampleParams = NonNullable<IReadmeExampleRequestConfig['params']>;

/**
 * Renders a config's example request as a call against the generated TypeScript SDK, the way the
 * SDK's own method signature takes it: positional parameters first, then one params object.
 *
 * @remarks
 * The call has to compile against the SDK (F34 acceptance 1), so it is checked against the method's
 * parameters rather than written as the config says: a parameter the method does not have, or a
 * required one the example leaves out, raises `InvalidReadmeExampleException` instead of producing a
 * snippet the compiler would reject. Value types, including nested ones, are rendered as written and not
 * checked against parameter types in M0.
 */
export class ReadmeExampleCallService {
  /**
   * @param typeScriptNamingService - cases resource, method and argument names the way the writer does.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Builds the call for one example request.
   *
   * @param model - the SDK model, which holds the methods the request's endpoint names.
   * @param request - the example request from the config.
   * @returns the callee and its arguments, for example `client.accounts.create` and
   *   `["{ name: 'Jane' }"]`.
   * @throws InvalidReadmeExampleException when the endpoint is not a configured method, or the
   *   params do not fit the method.
   */
  build(model: ISdkModel, request: IReadmeExampleRequestConfig): IReadmeExampleCall {
    const { resourceNames, method } = this.requireMethod(model.resources, request.endpoint);
    const params = request.params ?? {};
    this.assertNoUnknownParams(method, params);
    const positionalArguments = method.parameters
      .filter((parameter) => parameter.isPositional)
      .map((parameter) => this.requirePositionalValue(parameter, params));
    const fields = this.buildFields(method, params);
    const callee = [
      exampleClientName,
      ...[...resourceNames, method.name].map((name) =>
        this.typeScriptNamingService.toCamelCase(name, model.casing),
      ),
    ].join('.');
    return {
      callee,
      args: fields === null ? positionalArguments : [...positionalArguments, fields],
    };
  }

  /**
   * Finds the method an endpoint is bound to.
   *
   * @param resources - the resources to search, depth first.
   * @param endpoint - the example's `"<verb> <path>"`.
   * @throws InvalidReadmeExampleException when the endpoint is malformed or binds no method.
   */
  private requireMethod(
    resources: readonly IResourceModel[],
    endpoint: string,
  ): IExampleMethodMatch {
    const parts = endpointPattern.exec(endpoint.trim());
    const found =
      parts === null ? null : this.findMethod(resources, [], parts[1] ?? '', parts[2] ?? '');
    if (found === null) {
      throw new InvalidReadmeExampleException(
        defaultExampleKeyPath,
        `endpoint '${endpoint}' is not a configured method; write it as '<verb> <path>' exactly as under resources`,
      );
    }
    return found;
  }

  /**
   * Searches resources depth first for the method bound to a verb and path.
   *
   * @param resources - the resources to search.
   * @param parentNames - the resource names above `resources`.
   * @param verb - the endpoint's verb, in any case.
   * @param path - the endpoint's path template.
   * @returns the match, or `null` when no method the TypeScript SDK writes is bound to the
   *   endpoint: a resource or method excluded from `typescript` is skipped, because the README
   *   would otherwise call a method the SDK does not have. Of a method and its aliases, which share
   *   the endpoint, the method itself is preferred.
   */
  private findMethod(
    resources: readonly IResourceModel[],
    parentNames: readonly string[],
    verb: string,
    path: string,
  ): IExampleMethodMatch | null {
    const writtenResources = resources.filter(
      ({ excludedTargets }) => !excludedTargets.includes(typescriptTarget),
    );
    for (const resource of writtenResources) {
      const resourceNames = [...parentNames, resource.name];
      const matches = resource.methods.filter(
        (candidate) =>
          candidate.httpMethod.toString() === verb.toLowerCase() &&
          candidate.path === path &&
          !candidate.excludedTargets.includes(typescriptTarget),
      );
      const method = matches.find(({ aliasOf }) => aliasOf === null) ?? matches.at(0);
      const found =
        method === undefined
          ? this.findMethod(resource.subresources, resourceNames, verb, path)
          : { resourceNames, method };
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  /**
   * @throws InvalidReadmeExampleException when `params` names something the method does not take.
   */
  private assertNoUnknownParams(method: IMethodModel, params: ExampleParams): void {
    const known = new Set(method.parameters.map((parameter) => parameter.wireName));
    const unknown = Object.keys(params).filter((name) => !known.has(name));
    if (unknown.length > 0) {
      throw new InvalidReadmeExampleException(
        `${defaultExampleKeyPath}.params`,
        `${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not ${unknown.length === 1 ? 'a parameter' : 'parameters'} of ${method.name}`,
      );
    }
  }

  /**
   * @throws InvalidReadmeExampleException when the example gives no value for a positional parameter.
   */
  private requirePositionalValue(parameter: IParameterModel, params: ExampleParams): string {
    const value = params[parameter.wireName];
    if (value === undefined) {
      throw new InvalidReadmeExampleException(
        `${defaultExampleKeyPath}.params`,
        `${parameter.wireName} is a positional argument and needs a value`,
      );
    }
    return this.toLiteral(value);
  }

  /**
   * Builds the params object literal from the method's non-positional parameters.
   *
   * @returns the object literal; `{}` when the method has a params object and the example sets no
   *   field, so a per-request options argument still lands in the right position; or `null` when the
   *   method has no params object.
   * @throws InvalidReadmeExampleException when the example leaves out a required parameter.
   */
  private buildFields(method: IMethodModel, params: ExampleParams): string | null {
    const fieldParameters = method.parameters.filter((parameter) => !parameter.isPositional);
    const missing = fieldParameters.filter(
      (parameter) => parameter.isRequired && params[parameter.wireName] === undefined,
    );
    if (missing.length > 0) {
      throw new InvalidReadmeExampleException(
        `${defaultExampleKeyPath}.params`,
        `${missing.map((parameter) => parameter.wireName).join(', ')} required by ${method.name} but not given`,
      );
    }
    const fields = fieldParameters.flatMap((parameter) => {
      const value = params[parameter.wireName];
      return value === undefined
        ? []
        : [
            `${this.typeScriptNamingService.toPropertyKey(parameter.wireName)}: ${this.toLiteral(value)}`,
          ];
    });
    if (fields.length > 0) {
      return `{ ${fields.join(', ')} }`;
    }
    return method.paramsTypeName === null ? null : '{}';
  }

  /**
   * Writes a JSON value as TypeScript source: strings single-quoted, objects with their keys quoted
   * only when they are not identifiers, arrays and nested values to any depth.
   *
   * @param value - the value from the example's `params`.
   */
  private toLiteral(value: ReadmeExampleParamValue): string {
    if (typeof value === 'string') {
      const escaped = value
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r');
      return `'${escaped}'`;
    }
    if (Array.isArray(value)) {
      return `[${value.map((item: ReadmeExampleParamValue) => this.toLiteral(item)).join(', ')}]`;
    }
    if (value !== null && typeof value === 'object') {
      const entries = Object.entries(value).map(
        ([name, item]) =>
          `${this.typeScriptNamingService.toPropertyKey(name)}: ${this.toLiteral(item)}`,
      );
      return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
    }
    return String(value);
  }
}
