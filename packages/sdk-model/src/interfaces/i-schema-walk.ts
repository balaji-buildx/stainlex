/**
 * Where a schema walk is: the pointer of the node being typed, and the undeclared references being
 * expanded around it.
 */
export interface ISchemaWalk {
  /** The JSON pointer of the node being typed, which locates its findings. */
  jsonPointer: string;
  /**
   * The undeclared references being expanded, outermost first. Meeting one again is a cycle: a
   * recursive schema that is not a model.
   */
  expandingReferences: readonly string[];
}
