import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * Whether the method signature requires a parameter: it is required on the wire, or soft-required,
 * which the signature requires without the wire enforcing it (F6). The one rule every params field,
 * params argument and generated test follows.
 *
 * @param parameter - the parameter.
 * @returns whether the caller must pass it.
 */
export const isParameterRequiredInSignature = (
  parameter: Pick<IParameterModel, 'isRequired' | 'isSoftRequired'>,
): boolean => parameter.isRequired || parameter.isSoftRequired;

/**
 * Whether the SDK fills a parameter in and leaves it out of the signature: a required or
 * soft-required `x-stainless-const` constant (F19 rule 6). Any other constant, a 3.1 `const` or an
 * unmarked one-member enum, is a literal-typed field the caller passes.
 *
 * @param parameter - the parameter.
 * @returns whether the SDK sends the constant itself.
 */
export const isParameterFilledBySdk = (
  parameter: Pick<IParameterModel, 'type' | 'isRequired' | 'isSoftRequired'>,
): boolean =>
  parameter.type.kind === TypeReferenceKind.constant &&
  parameter.type.isAutoFilled &&
  isParameterRequiredInSignature(parameter);
