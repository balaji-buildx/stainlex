import { ArrayFormat, type IQuerySettingsModel, NestedFormat } from '@stainlex/sdk-model';

import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';

/** What the embedded `paramObj` promotes onto every params struct (`param.APIObject`'s methods). */
export const promotedMethodNames: readonly string[] = [
  'ExtraFields',
  'Overrides',
  'SetExtraFields',
];

/** The methods a params struct declares, by its encoding; header fields alone take none. */
export const encodingMethodNames: Readonly<Record<GoParamsEncoding, readonly string[]>> = {
  [GoParamsEncoding.json]: ['MarshalJSON', 'UnmarshalJSON'],
  [GoParamsEncoding.query]: ['URLQuery'],
  [GoParamsEncoding.multipart]: ['MarshalMultipart'],
  [GoParamsEncoding.headers]: [],
};

/**
 * A v2 JSON params struct's shadow `MarshalJSON` and `UnmarshalJSON` (H:volume.go:163-169@8dd4897).
 *
 * @param typeName - the struct's type name.
 * @returns the methods' lines.
 */
export const toJsonMarshalMethodLines = (typeName: string): string[] => [
  `func (r ${typeName}) MarshalJSON() (data []byte, err error) {`,
  `\ttype shadow ${typeName}`,
  '\treturn param.MarshalObject(r, (*shadow)(&r))',
  '}',
  `func (r *${typeName}) UnmarshalJSON(data []byte) error {`,
  '\treturn apijson.UnmarshalRoot(data, r)',
  '}',
];

/**
 * A v2 params struct's `MarshalJSON` and `UnmarshalJSON` when it holds its body whole
 * (`findWholeBodyModelName`): the field is marshalled as the body itself
 * (H:instance.go:1786-1791@8dd4897).
 *
 * @param typeName - the struct's type name.
 * @param fieldName - the Go name of the field that holds the body.
 * @returns the methods' lines.
 */
export const toWholeBodyMarshalMethodLines = (typeName: string, fieldName: string): string[] => [
  `func (r ${typeName}) MarshalJSON() (data []byte, err error) {`,
  `	return shimjson.Marshal(r.${fieldName})`,
  '}',
  `func (r *${typeName}) UnmarshalJSON(data []byte) error {`,
  '	return apijson.UnmarshalRoot(data, r)',
  '}',
];

/** The `apiquery` constant of each `query_settings.array_format` (H:volume.go:179-182@8dd4897). */
export const arrayQueryFormats: Readonly<Record<ArrayFormat, string>> = {
  [ArrayFormat.comma]: 'ArrayQueryFormatComma',
  [ArrayFormat.repeat]: 'ArrayQueryFormatRepeat',
  [ArrayFormat.indices]: 'ArrayQueryFormatIndices',
  [ArrayFormat.brackets]: 'ArrayQueryFormatBrackets',
};

/** The `apiquery` constant of each `query_settings.nested_format` (H:volume.go:179-182@8dd4897). */
export const nestedQueryFormats: Readonly<Record<NestedFormat, string>> = {
  [NestedFormat.brackets]: 'NestedQueryFormatBrackets',
  [NestedFormat.dots]: 'NestedQueryFormatDots',
};

/**
 * The body of a v2 multipart params struct's `MarshalMultipart()`, after its signature line
 * (H:build.go:279-295@8dd4897).
 */
export const multipartMarshalBodyLines: readonly string[] = [
  '\tbuf := bytes.NewBuffer(nil)',
  '\twriter := multipart.NewWriter(buf)',
  '\terr = apiform.MarshalRoot(r, writer)',
  '\tif err == nil {',
  '\t\terr = apiform.WriteExtras(writer, r.ExtraFields())',
  '\t}',
  '\tif err != nil {',
  '\t\twriter.Close()',
  '\t\treturn nil, "", err',
  '\t}',
  '\terr = writer.Close()',
  '\tif err != nil {',
  '\t\treturn nil, "", err',
  '\t}',
  '\treturn buf.Bytes(), writer.FormDataContentType(), nil',
];

/**
 * A v2 params struct's methods, by its encoding, below `URLQuery`'s doc comment: the query string's
 * `URLQuery()` with the SDK's `query_settings` (H:volume.go:177-182@8dd4897), a multipart body's
 * `MarshalMultipart()` (H:build.go:279-295@8dd4897), a JSON body's shadow methods, and none for
 * header fields alone (moved out of `ParamStructService` in task 636 fix round 1, unchanged).
 *
 * @param typeName - the struct's type name.
 * @param encoding - the struct's encoding.
 * @param querySettings - the SDK's `query_settings`.
 * @returns the methods' lines.
 */
export const toParamsMethodLines = (
  typeName: string,
  encoding: GoParamsEncoding,
  querySettings: IQuerySettingsModel,
): string[] => {
  if (encoding === GoParamsEncoding.query) {
    return [
      `func (r ${typeName}) URLQuery() (v url.Values, err error) {`,
      '	return apiquery.MarshalWithSettings(r, apiquery.QuerySettings{',
      `		ArrayFormat:  apiquery.${arrayQueryFormats[querySettings.arrayFormat]},`,
      `		NestedFormat: apiquery.${nestedQueryFormats[querySettings.nestedFormat]},`,
      '	})',
      '}',
    ];
  }
  if (encoding === GoParamsEncoding.headers) {
    return [];
  }
  if (encoding === GoParamsEncoding.multipart) {
    return [
      `func (r ${typeName}) MarshalMultipart() (data []byte, contentType string, err error) {`,
      ...multipartMarshalBodyLines,
      '}',
    ];
  }
  return toJsonMarshalMethodLines(typeName);
};
