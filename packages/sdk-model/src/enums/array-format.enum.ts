/**
 * How the SDK writes an array into a query string: `query_settings.array_format` (F19 contract 1).
 * The values and the default, `comma`, are the config reference's
 * (`config-reference-client-and-runtime.md`, CR:114-115).
 */
export enum ArrayFormat {
  /** One comma-separated value: `ids=a,b`. The default. */
  comma = 'comma',
  /** One pair per item, never collapsed: `ids=a&ids=b`. */
  repeat = 'repeat',
  /** One pair per item, its index in the key: `ids[0]=a&ids[1]=b`. */
  indices = 'indices',
  /** One pair per item, `[]` after the key: `ids[]=a&ids[]=b`. */
  brackets = 'brackets',
}
