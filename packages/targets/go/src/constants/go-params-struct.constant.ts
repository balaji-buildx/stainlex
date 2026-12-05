import { ParameterLocation, TypeReferenceKind } from '@stainlex/sdk-model';

import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import { GoParamsFieldRun } from '../enums/go-params-field-run.enum.js';
import type { IGoParamsField } from '../interfaces/i-go-params-field.js';

/** The prefix of an optional or nullable primitive's Go type. */
export const optPrefix = 'param.Opt[';

/** The prefix of a constant's Go type. */
export const constantPrefix = 'constant.';

/**
 * The run a params field is ordered in, by its requiredness and Go type (`ParamStructService`'s
 * field order; moved here in task 636 part B, unchanged).
 *
 * @param field - the field.
 * @param goType - its Go type.
 * @returns the run.
 */
export function toFieldRun(field: IGoParamsField, goType: string): GoParamsFieldRun {
  if (field.location === ParameterLocation.header) {
    return GoParamsFieldRun.header;
  }
  if (field.location === ParameterLocation.path) {
    return GoParamsFieldRun.path;
  }
  if (goType.startsWith(constantPrefix)) {
    return GoParamsFieldRun.constant;
  }
  const isOpt = goType.startsWith(optPrefix);
  if (field.isRequired) {
    return isOpt ? GoParamsFieldRun.requiredOpt : GoParamsFieldRun.requiredOther;
  }
  return isOpt ? GoParamsFieldRun.optionalOpt : GoParamsFieldRun.optionalOther;
}

/**
 * The packages a v2 params struct's encoding uses: `apijson` and `param` for a JSON body, `net/url`
 * and `apiquery` for the query string, `bytes`, `mime/multipart` and `apiform` for a multipart body.
 *
 * @param encoding - the struct's encoding.
 * @param modulePath - the SDK's module path.
 * @returns the import paths.
 */
export function listEncodingImports(encoding: GoParamsEncoding, modulePath: string): string[] {
  const encodingImports: Record<GoParamsEncoding, string[]> = {
    [GoParamsEncoding.json]: [`${modulePath}/internal/apijson`, `${modulePath}/packages/param`],
    [GoParamsEncoding.query]: ['net/url', `${modulePath}/internal/apiquery`],
    [GoParamsEncoding.multipart]: ['bytes', 'mime/multipart', `${modulePath}/internal/apiform`],
    [GoParamsEncoding.headers]: [],
  };
  return encodingImports[encoding];
}

/**
 * The sentence a params struct's doc ends with, naming its required fields in wire order: "The
 * property X is required." or "The properties A, B are required." (H:ingress.go:148, 206@8dd4897).
 *
 * @param requiredNames - the required fields' Go names.
 * @returns the sentence, or `null` when none is required.
 */
export function toRequiredFieldsLine(requiredNames: readonly string[]): string | null {
  const isOne = requiredNames.length === 1;
  return requiredNames.length === 0
    ? null
    : `The ${isOne ? 'property' : 'properties'} ${requiredNames.join(', ')} ${isOne ? 'is' : 'are'} required.`;
}

/**
 * A constant params field's value, for its `default:"…"` tag (A:message.go:6613-6614@80df704).
 *
 * @param field - the field.
 * @returns the value, or `''` for a field that is not a constant.
 */
export function toConstantValue(field: IGoParamsField): string {
  return field.type.kind === TypeReferenceKind.constant ? String(field.type.value) : '';
}

/** The format a multipart file field keeps in its `format` tag (H:build.go:247@8dd4897). */
const goBinaryFormat = 'binary';

/** The Go type of a multipart file field (H:build.go:247@8dd4897). */
const fileType = 'io.Reader';

/**
 * The type of a file field: `io.Reader` for a required, non-nullable binary file in a multipart
 * body (H:build.go:247@8dd4897); any other file is refused (`ParamTypeService`; moved here in task
 * 636 B2, unchanged).
 *
 * @param field - a params field holding a file.
 * @param encoding - its struct's encoding.
 * @returns the Go type, or `null` when v2 does not write it.
 */
export function toFileFieldType(field: IGoParamsField, encoding: GoParamsEncoding): string | null {
  const { type } = field;
  const isWrittenFile =
    encoding === GoParamsEncoding.multipart &&
    field.isRequired &&
    !type.isNullable &&
    type.kind === TypeReferenceKind.primitive &&
    type.format === goBinaryFormat;
  return isWrittenFile ? fileType : null;
}
