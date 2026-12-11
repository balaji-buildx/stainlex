/**
 * The part of a JSON Schema the reader walks to find keys a Runscope record does not list: an object's `properties`
 * and an array's `items`.
 */
export interface IRunscopeSchemaNode {
  /** The other JSON Schema keywords (`type`, `required`), which the walk ignores; lets a `SchemaObject` be passed. */
  [keyword: string]: unknown;
  /** The keys an object lists, each with its schema. */
  properties?: Record<string, IRunscopeSchemaNode>;
  /** The schema of an array's entries. */
  items?: IRunscopeSchemaNode;
}
