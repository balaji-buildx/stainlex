import type { JsonValue } from '@stainlex/config';
import {
  type IMethodModel,
  type IReadmeExampleModel,
  type IResourceModel,
  type ISdkModel,
  isParameterFilledBySdk,
} from '@stainlex/sdk-model';
import type { TypeScriptNamingService } from '@stainlex/target-typescript';

import { exampleClientName } from '../constants/readme-example.constant.js';
import type { IReadmeExampleCall } from '../interfaces/i-readme-example-call.js';

/**
 * Renders a README example as a call against the generated TypeScript SDK, the way the SDK's own
 * method signature takes it: positional parameters first, then one params object.
 *
 * @remarks
 * The SDK model has already resolved the example to its method and kept only the params that fit
 * it, reporting the rest (F34, G47-I3), so the call compiles against the SDK (F34 acceptance 1).
 * Value types, including nested ones, are rendered as written and not checked against parameter
 * types in M1a.
 */
export class ReadmeExampleCallService {
  /**
   * @param typeScriptNamingService - cases resource, method and argument names the way the writer does.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Builds the call for one README example.
   *
   * @param model - the SDK model, which holds the method the example calls.
   * @param example - the example, resolved to its method.
   * @returns the callee and its arguments, for example `client.accounts.create` and
   *   `["{ name: 'Jane' }"]`.
   * @throws Error when the example names no method of the model, or gives a positional parameter
   *   no value, which the SDK model never lets through: a broken invariant, not a user error.
   */
  build(model: ISdkModel, example: IReadmeExampleModel): IReadmeExampleCall {
    const method = this.requireMethod(model, example);
    const positionalArguments = method.parameters
      .filter((parameter) => parameter.isPositional)
      .map(({ wireName }) => {
        const value = example.params[wireName];
        if (value === undefined) {
          throw new Error(`README example ${example.name} gives no ${wireName}`);
        }
        return this.toLiteral(value);
      });
    const fields = this.buildFields(method, example);
    const callee = [
      exampleClientName,
      ...[...example.resourcePath, method.name].map((name) =>
        this.typeScriptNamingService.toCamelCase(name, model.casing),
      ),
    ].join('.');
    return {
      callee,
      args: fields === null ? positionalArguments : [...positionalArguments, fields],
    };
  }

  /**
   * Finds the method a README example calls, through its resource path.
   *
   * @throws Error when the path or the method is not in the model.
   */
  private requireMethod(model: ISdkModel, example: IReadmeExampleModel): IMethodModel {
    let resources: readonly IResourceModel[] = model.resources;
    let methods: readonly IMethodModel[] = model.client.methods;
    for (const name of example.resourcePath) {
      const resource = resources.find((candidate) => candidate.name === name);
      resources = resource?.subresources ?? [];
      methods = resource?.methods ?? [];
    }
    const method = methods.find(({ name }) => name === example.methodName);
    if (method === undefined) {
      throw new Error(
        `README example ${example.name} names ${[...example.resourcePath, example.methodName].join('.')}, which is not a method of the SDK model`,
      );
    }
    return method;
  }

  /**
   * Builds the params object literal from the method's non-positional parameters: each value read
   * by its wire name, as the example's `params` give it, and keyed by the name the SDK gives it.
   *
   * @returns the object literal; `{}` when the method has a params object and the example sets no
   *   field, so a per-request options argument still lands in the right position; or `null` when the
   *   method has no params object.
   */
  private buildFields(method: IMethodModel, example: IReadmeExampleModel): string | null {
    const fields = method.parameters
      .filter((parameter) => !parameter.isPositional && !isParameterFilledBySdk(parameter))
      .flatMap((parameter) => {
        const value = example.params[parameter.wireName];
        return value === undefined
          ? []
          : [
              `${this.typeScriptNamingService.toPropertyKey(parameter.name)}: ${this.toLiteral(value)}`,
            ];
      });
    if (fields.length > 0) {
      return `{ ${fields.join(', ')} }`;
    }
    const hasParamsObject =
      method.paramsComposedModels.length > 0 ||
      method.parameters.some(
        (parameter) => !parameter.isPositional && !isParameterFilledBySdk(parameter),
      );
    return hasParamsObject ? '{}' : null;
  }

  /**
   * Writes a JSON value as TypeScript source: strings single-quoted, objects with their keys quoted
   * only when they are not identifiers, arrays and nested values to any depth.
   *
   * @param value - the value from the example's `params`.
   */
  private toLiteral(value: JsonValue): string {
    if (typeof value === 'string') {
      const escaped = value
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r');
      return `'${escaped}'`;
    }
    if (Array.isArray(value)) {
      return `[${value.map((item: JsonValue) => this.toLiteral(item)).join(', ')}]`;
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
