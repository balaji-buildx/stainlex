import type { JsonValue } from '@stainlex/config';
import {
  type IMethodModel,
  type IReadmeExampleModel,
  type IResourceModel,
  type ISdkModel,
  isParamsField,
  isPositionalArgument,
  isSpreadBody,
  listSpreadBodyFieldNames,
} from '@stainlex/sdk-model';
import type { LiteralTypeService, TypeScriptNamingService } from '@stainlex/target-typescript';

import type { IReadmeExampleCall } from '../interfaces/i-readme-example-call.js';
import type { ReadmeSuppliedValues } from '../interfaces/i-readme-supplied-values.js';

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
   * @param literalTypeService - writes every string value, escaped as the writer's own literals are.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly literalTypeService: LiteralTypeService,
  ) {}

  /**
   * Builds the call for one README example.
   *
   * @param model - the SDK model, which holds the method the example calls.
   * @param example - the example, resolved to its method.
   * @param suppliedValues - values the section writes itself, as source text keyed by wire name,
   *   which win over the example's `params`: a dual-mode stream's `stream: true`, or the
   *   `file_uploads` file. None by default.
   * @returns the callee, its arguments and the method, for example `client.accounts.create` and
   *   `["{ name: 'Jane' }"]`. The client is named `model.readme.clientVariableName`.
   * @throws Error when the example names no method of the model, or gives a positional parameter
   *   no value, which the SDK model never lets through: a broken invariant, not a user error.
   */
  build(
    model: ISdkModel,
    example: IReadmeExampleModel,
    suppliedValues: ReadmeSuppliedValues = {},
  ): IReadmeExampleCall {
    const method = this.requireMethod(model, example);
    const positionalArguments = method.parameters
      .filter(isPositionalArgument)
      .map(({ wireName }) => {
        const value = this.renderValue(example, wireName, suppliedValues);
        if (value === null) {
          throw new Error(`README example ${example.name} gives no ${wireName}`);
        }
        return value;
      });
    const fields = this.buildFields(method, example, suppliedValues);
    const callee = [
      model.readme.clientVariableName,
      ...[...example.resourcePath, method.name].map((name) =>
        this.typeScriptNamingService.toCamelCase(name, model.casing),
      ),
    ].join('.');
    return {
      callee,
      args: fields === null ? positionalArguments : [...positionalArguments, fields],
      method,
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
   * by its wire name, as the example's `params` give it, and keyed by the name the SDK gives it. A
   * body that spreads into its variants (`IMethodModel.isBodySpread`) gives its variants' fields
   * instead of the body field (`listSpreadBodyFieldNames`), as the spread params type takes them.
   *
   * @returns the object literal; `{}` when the method has a params object and the example sets no
   *   field, so a per-request options argument still lands in the right position; or `null` when the
   *   method has no params object.
   */
  private buildFields(
    method: IMethodModel,
    example: IReadmeExampleModel,
    suppliedValues: ReadmeSuppliedValues,
  ): string | null {
    const named = method.parameters
      .filter((parameter) => isParamsField(parameter) && !isSpreadBody(method, parameter))
      .map(({ wireName, name }): [string, string] => [wireName, name]);
    const spread = listSpreadBodyFieldNames(method).map((name): [string, string] => [name, name]);
    const fields = [...named, ...spread].flatMap(([wireName, name]) => {
      const value = this.renderValue(example, wireName, suppliedValues);
      return value === null
        ? []
        : [`${this.typeScriptNamingService.toPropertyKey(name)}: ${value}`];
    });
    if (fields.length > 0) {
      return `{ ${fields.join(', ')} }`;
    }
    const hasParamsObject =
      method.paramsComposedModels.length > 0 || method.parameters.some(isParamsField);
    return hasParamsObject ? '{}' : null;
  }

  /**
   * Renders one parameter's value: the section's own when it supplies one, else the example's.
   *
   * @returns the source text, or `null` when neither gives the parameter a value.
   */
  private renderValue(
    example: IReadmeExampleModel,
    wireName: string,
    suppliedValues: ReadmeSuppliedValues,
  ): string | null {
    const supplied = suppliedValues[wireName];
    const value = example.params[wireName];
    if (supplied !== undefined) {
      return supplied;
    }
    return value === undefined ? null : this.toLiteral(value);
  }

  /**
   * Writes a JSON value as TypeScript source: strings single-quoted, objects with their keys quoted
   * only when they are not identifiers, arrays and nested values to any depth.
   *
   * @param value - the value from the example's `params`.
   */
  toLiteral(value: JsonValue): string {
    if (typeof value === 'string') {
      return this.literalTypeService.renderLiteral(value);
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
