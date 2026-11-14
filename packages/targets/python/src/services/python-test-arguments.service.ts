import { type IParameterModel, ParameterLocation } from '@stainlex/sdk-model';

import type { IMethodTestContext } from '../interfaces/i-method-test-context.js';
import type { IPythonTestCall } from '../interfaces/i-python-test-call.js';
import type { PythonTestValueService } from './python-test-value.service.js';

/**
 * Derives and writes the arguments of a generated test call (F35, M5a task 421):
 * - the positional path value first, then the keyword arguments, the required ones first, as the
 *   resource signature orders them (`A tests/api_resources/beta/skills/test_versions.py:104-106@40155da`);
 * - a positional value is written bare only when the method has no other parameter
 *   (`O tests/api_resources/test_agency.py:22-24@b90fe1f`); otherwise as a keyword, even where it is
 *   the call's only argument; for several positional path parameters and nothing else no reference
 *   shows the form, so the same rule applies (UNCONFIRMED) (`O tests/api_resources/test_arrival_and_departure.py:26-30@b90fe1f`,
 *   `A tests/api_resources/test_models.py:23-25@40155da`);
 * - a required parameter, path parameters included, with no derived value is never written as `""`:
 *   the call is not written and the method is reported (`missingRequiredName`); nor is any value
 *   that needs a rule not derived yet, or an optional one with no value, left out silently
 *   (`refusal`, ON-67).
 */
export class PythonTestArgumentsService {
  /**
   * @param pythonTestValueService - derives each argument's value.
   */
  constructor(private readonly pythonTestValueService: PythonTestValueService) {}

  /**
   * Derives a call's arguments.
   *
   * @param parameters - the method's parameters Python writes.
   * @param context - the written models.
   * @param isAllParams - whether the optional parameters are passed too.
   * @returns the arguments, whether the positional one is a keyword, and a required parameter with
   *   no value, if any.
   */
  listArguments(
    parameters: readonly IParameterModel[],
    context: IMethodTestContext,
    isAllParams: boolean,
  ): IPythonTestCall {
    const refusals: string[] = [];
    const valueContext = {
      modelsByName: context.modelsByName,
      isAllParams,
      enteredModels: [],
      refusals,
      discriminator: null,
    };
    const isPositionalPath = ({ isPositional, location }: IParameterModel): boolean =>
      isPositional && location === ParameterLocation.path;
    const keywords = parameters.filter((parameter) => !isPositionalPath(parameter));
    const ordered = [
      ...parameters.filter(isPositionalPath),
      ...keywords.filter(({ isRequired }) => isRequired),
      ...keywords.filter(({ isRequired }) => !isRequired && isAllParams),
    ];
    const derived = ordered.map((parameter) => ({
      parameter,
      value: this.pythonTestValueService.renderValue(
        parameter.type,
        parameter.wireName,
        parameter.example,
        valueContext,
      ),
    }));
    const missing = derived.find(({ parameter, value }) => value === null && parameter.isRequired);
    const droppedOptional = derived.find(
      ({ parameter, value }) => value === null && !parameter.isRequired,
    );
    if (droppedOptional !== undefined) {
      refusals.push(`${droppedOptional.parameter.name}: an optional parameter with no value`);
    }
    return {
      arguments: derived
        .filter(({ value }) => value !== null)
        .map(({ parameter, value }) => ({
          name: parameter.name,
          value: value ?? '',
          isPath: parameter.location === ParameterLocation.path,
          isPositional: isPositionalPath(parameter),
        })),
      isPositionalKeyword: parameters.length > 1,
      missingRequiredName: missing?.parameter.name ?? null,
      refusal: refusals[0] ?? null,
    };
  }

  /**
   * Writes a call's arguments, each with its trailing comma.
   *
   * @param call - the arguments.
   * @param emptiedName - a path parameter written as `""`, for `test_path_params_<m>`; `null` for none.
   * @returns the argument texts.
   */
  renderArguments(call: IPythonTestCall, emptiedName: string | null): string[] {
    return call.arguments.map(({ name, value, isPositional }) => {
      const text = name === emptiedName ? '""' : value;
      return isPositional && !call.isPositionalKeyword ? `${text},` : `${name}=${text},`;
    });
  }

  /**
   * The path parameters `test_path_params_<m>` empties, one `pytest.raises` each: the keyword ones
   * first, then the positional ones in path order (`A tests/api_resources/beta/skills/test_versions.py:117-128@40155da`).
   * The writer refuses a path parameter that is not positional today, so every one is positional.
   *
   * @param call - the call's arguments.
   * @returns the names, in that order.
   */
  listEmptiedPathNames(call: IPythonTestCall): string[] {
    const paths = call.arguments.filter(({ isPath }) => isPath);
    return [
      ...paths.filter(({ isPositional }) => !isPositional),
      ...paths.filter(({ isPositional }) => isPositional),
    ].map(({ name }) => name);
  }
}
