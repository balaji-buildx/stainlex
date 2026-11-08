/**
 * What a schema value written as `openapi_uri` is written resolves to (F7, F14): a canonical
 * reference, or why it names no one schema.
 */
export interface ISchemaUriResolution {
  /** The canonical reference, such as `#/components/schemas/Account`, or `null` when there is none. */
  reference: string | null;
  /**
   * Why a JSONPath names no one schema, worded to follow the value (`matches 2 schemas, and must
   * match exactly one`); `null` when there is a reference, or for a JMESPath query.
   */
  problem: string | null;
  /** Whether the value is a JMESPath query, which is not honoured yet (erratum 33-R3). */
  isQuery: boolean;
}
