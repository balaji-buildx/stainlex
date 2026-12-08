import type { Node } from 'web-tree-sitter';

import type { IDeclarationShape } from './i-declaration-shape.js';

/**
 * One child of a scope that declares something, as the TypeScript merge grammar reads it on its
 * first pass over the scope (F37, the AST merge): the node, its shape, and what comes before it.
 */
export interface IShapedNode {
  /** The declaration's node. */
  readonly node: Node;
  /** Its kind and name. */
  readonly shape: IDeclarationShape;
  /** Where the comments and decorators directly above it start, or `null` when there are none. */
  readonly leadStart: number | null;
  /** Whether the declaration before it, with only comments and decorators between, is an overload signature. */
  readonly followsSignature: boolean;
}
