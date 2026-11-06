/**
 * How the SDK writes an array into a query string, `query_settings.array_format` (F19 contract 1),
 * or into a multipart body, `multipart_settings.array_format` (F15 contract 3). The values and the
 * query default, `comma`, are the config reference's (`config-reference-client-and-runtime.md`,
 * CR:114-115); the TypeScript multipart default is `brackets` (F15 contract 4). Each example below
 * is the query form; a multipart body writes the same keys as parts.
 */
export enum ArrayFormat {
  /** One comma-separated value: `ids=a,b`. The query default. */
  comma = 'comma',
  /** One pair per item, never collapsed: `ids=a&ids=b`. */
  repeat = 'repeat',
  /** One pair per item, its index in the key: `ids[0]=a&ids[1]=b`. */
  indices = 'indices',
  /** One pair per item, `[]` after the key: `ids[]=a&ids[]=b`. The TypeScript multipart default. */
  brackets = 'brackets',
}
