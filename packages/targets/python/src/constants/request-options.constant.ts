import { HttpMethod, type IMethodModel, type IParameterModel } from '@stainlex/sdk-model';
import { DiagnosticSeverity, type ITargetWarning } from '@stainlex/writer-kit';

import type { IPythonImport } from '../interfaces/i-python-import.js';
import { pythonImports } from './python-imports.constant.js';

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

/**
 * The fixed keyword tail of every method (`O resources/agency.py:49-52@b90fe1f`), after a comment of
 * stainlex's own wording.
 */
export const tailLines: readonly string[] = [
  '        # Extra request parameters, for anything the arguments above do not cover.',
  '        extra_headers: Headers | None = None,',
  '        extra_query: Query | None = None,',
  '        extra_body: Body | None = None,',
  '        timeout: float | httpx.Timeout | None | NotGiven = not_given,',
];

/**
 * The keyword a method of a client with an idempotency header takes after the tail, for the key its
 * requests send. UNCONFIRMED: no pinned Python SDK sets an idempotency header, so no method shows it;
 * the runtime's `make_request_options(idempotency_key=)` is the one thing observed
 * (`O _base_client.py:1950-1978@b90fe1f`).
 */
export const idempotencyKeyLines: readonly string[] = [
  '        idempotency_key: str | None = None,',
];

/** What the tail's annotations import (`O resources/agency.py:7@b90fe1f`). */
export const tailImports: readonly IPythonImport[] = [
  pythonImports.body,
  pythonImports.query,
  pythonImports.headers,
  pythonImports.notGivenType,
  pythonImports.notGiven,
];

/** The request options every call passes (`O resources/agency.py:70-72@b90fe1f`). */
export const requestOptionArguments = requestOptionNames
  .map((name) => `${name}=${name}`)
  .join(', ');
