import { HttpMethod, type IMethodModel, type IParameterModel } from '@stainlex/sdk-model';
import { DiagnosticSeverity, type ITargetWarning } from '@stainlex/writer-kit';

/**
 * The request options every written method takes after its own arguments, as written
 * (`O resources/agency.py:49-52,70-72@b90fe1f`).
 */
export const requestOptionNames: readonly string[] = [
  'extra_headers',
  'extra_query',
  'extra_body',
  'timeout',
];

/**
 * The request option a method that is not a GET takes when the client has an idempotency header
 * (F12 contract 7; its argument is UNCONFIRMED, see `ResourceMethodService`).
 */
const idempotencyKeyOptionName = 'idempotency_key';

/** The catalogued code of a param that shadows a request option (`diagnostics-catalogue.md`, Error). */
const requestParamShadowsDefaultCode = 'Python/RequestParamShadowsDefault';

/**
 * Finds the first parameter of a method whose argument, named as written
 * (`PythonLayoutService.listWrittenParameters`, task 476), has a request option's name, which the
 * method's signature would then declare twice.
 *
 * @remarks
 * Stainless renames such a param (`Python/RequestParamShadowsDefault`); the renaming rule is
 * UNCONFIRMED, so the writer refuses the method instead of guessing a name (task 417).
 *
 * @param method - the method.
 * @param parameters - its written parameters, each named as written.
 * @param hasIdempotencyHeader - whether the client has an idempotency header, which makes
 *   `idempotency_key` a request option of a method that is not a GET.
 * @returns the parameter, or `null` when none shadows a request option.
 */
export function findShadowingParameter(
  method: IMethodModel,
  parameters: readonly IParameterModel[],
  hasIdempotencyHeader: boolean,
): IParameterModel | null {
  const takesIdempotencyKey = hasIdempotencyHeader && method.httpMethod !== HttpMethod.get;
  const optionNames = takesIdempotencyKey
    ? [...requestOptionNames, idempotencyKeyOptionName]
    : requestOptionNames;
  return parameters.find(({ name }) => optionNames.includes(name)) ?? null;
}

/**
 * Finds the `Python/RequestParamShadowsDefault` Error of a method: a parameter named after a request
 * option (`findShadowingParameter`), located at the parameter. The method is refused beside it.
 *
 * @param resourceName - the method's resource, which names the subject.
 * @param method - the method.
 * @param parameters - its written parameters, each named as written.
 * @param hasIdempotencyHeader - whether the client has an idempotency header.
 * @returns the Error, or `null` when no parameter shadows a request option.
 */
export function findShadowingParameterError(
  resourceName: string,
  method: IMethodModel,
  parameters: readonly IParameterModel[],
  hasIdempotencyHeader: boolean,
): ITargetWarning | null {
  const parameter = findShadowingParameter(method, parameters, hasIdempotencyHeader);
  return parameter === null
    ? null
    : {
        code: requestParamShadowsDefaultCode,
        severity: DiagnosticSeverity.error,
        specPointer: parameter.specPointer,
        description: `method ${resourceName}.${method.name}: parameter ${parameter.wireName} shadows the request option ${parameter.name}, and the rule Stainless renames it by is UNCONFIRMED`,
      };
}
