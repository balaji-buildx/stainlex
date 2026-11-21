import { ArrayFormat, NestedFormat } from '@stainlex/sdk-model';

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
