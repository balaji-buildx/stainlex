import type { Node } from 'web-tree-sitter';

/**
 * A declaration's kind and name as the TypeScript merge grammar reads them from a node, before its
 * span is known (F37, the AST merge).
 */
export interface IDeclarationShape {
  /** What it is, for example `method`. */
  readonly kind: string;
  /** Its name, with the modifiers that let two members share it (`static`, `get`, `set`). */
  readonly name: string;
  /** Whether it is an overload signature, which the next declaration of its key may continue. */
  readonly isSignature: boolean;
  /** The class body whose members are listed too, or `null`. */
  readonly body: Node | null;
}
