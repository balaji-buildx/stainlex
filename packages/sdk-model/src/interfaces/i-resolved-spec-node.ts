/**
 * A spec node reached through any `$ref` chain into `components`, with the pointer of the node
 * itself (ruling S6).
 *
 * @typeParam TNode - the node's type, for example `IOpenApiParameter`.
 */
export interface IResolvedSpecNode<TNode> {
  /** The node: the one written inline, or the component its `$ref` chain ends at. */
  node: TNode;
  /**
   * The JSON pointer of that node, which locates its findings: the inline entry
   * (`/paths/~1items/get/parameters/0`), or the component (`/components/parameters/Cursor`).
   */
  specPointer: string;
}
