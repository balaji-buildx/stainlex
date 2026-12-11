import type { JsonValue } from '@stainlex/config';
import { ParameterLocation, type IMethodModel, type IParameterModel } from '@stainlex/sdk-model';

import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import type { IPlacedArguments } from '../interfaces/i-placed-arguments.js';

/**
 * Places a `call` step's `with` arguments by the method's parameters (F48, appendix A.2).
 */
export class OperationArgumentService {
  /**
   * Sorts each argument into the path, query, headers, cookies or body, by its parameter's `location`.
   *
   * @remarks
   * Each key is an `IParameterModel.name`. A body spread across variants (`isBodySpread`) takes the keys no
   * parameter names as body fields. A `null` query argument is left out; an array one repeats the name.
   *
   * @param call - the operation as written, for messages.
   * @param method - the method whose parameters name the keys.
   * @param args - the resolved `with` arguments.
   * @returns the arguments by placement.
   * @throws CallStepInvalidException when a key is no parameter, or a path parameter has no value.
   */
  place(
    call: string,
    method: IMethodModel,
    args: ReadonlyMap<string, JsonValue>,
  ): IPlacedArguments {
    const placed: IPlacedArguments = {
      path: {},
      query: [],
      headers: {},
      cookies: {},
      body: {},
      wholeBody: undefined,
    };
    for (const [key, value] of args) {
      const parameter = method.parameters.find(({ name }) => name === key);
      if (parameter === undefined) {
        placed.body[key] = this.requireSpreadField(call, method, key, value);
      } else if (parameter.location === ParameterLocation.body) {
        this.placeBody(method, parameter, value, placed);
      } else {
        this.placeParameter(parameter, value, placed);
      }
    }
    const missing = method.parameters.find(
      ({ location, wireName }) => location === ParameterLocation.path && !(wireName in placed.path),
    );
    if (missing !== undefined) {
      throw new CallStepInvalidException(
        call,
        `the path parameter ${missing.name} has no value in with`,
      );
    }
    return placed;
  }

  /** A key no parameter names is a body field of a spread body; anywhere else it is a mistake. */
  private requireSpreadField(
    call: string,
    method: IMethodModel,
    key: string,
    value: JsonValue,
  ): JsonValue {
    if (!method.isBodySpread) {
      const names = method.parameters.map(({ name }) => name).join(', ');
      throw new CallStepInvalidException(
        call,
        `${key} is not a parameter; it takes ${names === '' ? 'none' : names}`,
      );
    }
    return value;
  }

  /** A body parameter: the whole body, or one field of it. */
  private placeBody(
    method: IMethodModel,
    parameter: IParameterModel,
    value: JsonValue,
    placed: IPlacedArguments,
  ): void {
    if (method.bodyParameterName === parameter.name) {
      placed.wholeBody = value;
    } else {
      placed.body[parameter.wireName] = value;
    }
  }

  /** A path, query, header or cookie parameter. */
  private placeParameter(
    parameter: IParameterModel,
    value: JsonValue,
    placed: IPlacedArguments,
  ): void {
    const { location, wireName } = parameter;
    if (location === ParameterLocation.query) {
      const values = [value].flat();
      placed.query.push(
        ...values
          .filter((item) => item !== null)
          .map((item): [string, string] => [wireName, this.toText(item)]),
      );
    } else if (location === ParameterLocation.path) {
      placed.path[wireName] = this.toText(value);
    } else if (location === ParameterLocation.header) {
      placed.headers[wireName.toLowerCase()] = this.toText(value);
    } else {
      placed.cookies[wireName] = this.toText(value);
    }
  }

  /** A value as it travels in a path, query, header or cookie: a string as is, anything else as JSON. */
  private toText(value: JsonValue): string {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
}
