import { ArrayFormat, NestedFormat } from '@stainlex/sdk-model';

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
