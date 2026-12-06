import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * Finds the node a local JSON pointer names in the bundled spec.
 *
 * @param root - the bundled spec.
 * @param pointer - a pointer such as `/paths/~1accounts/post`, or a `#/…` reference.
 * @returns the node, or `undefined` when the pointer names nothing.
 */
function findNode(root: IJsonObject, pointer: string): JsonValue | undefined {
  const tokens = pointer
    .replace(/^#/, '')
    .split('/')
    .slice(1)
    .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));
  let node: JsonValue | undefined = root;
  for (const token of tokens) {
    node = isJsonObject(node) ? node[token] : undefined;
  }
  return node;
}

/**
 * Collects the local `$ref`s below a node, at any depth, into the list still to follow.
 *
 * @param node - the node.
 * @param pending - the references still to follow; filled in place.
 */
function collectReferences(node: JsonValue | undefined, pending: string[]): void {
  if (isJsonArray(node)) {
    node.forEach((item) => {
      collectReferences(item, pending);
    });
    return;
  }
  if (!isJsonObject(node)) {
    return;
  }
  const reference = node.$ref;
  if (typeof reference === 'string' && reference.startsWith('#/')) {
    pending.push(reference);
  }
  Object.values(node).forEach((child) => {
    collectReferences(child, pending);
  });
}

/**
 * Lists every local `$ref` the bound operations name in the spec, at any depth and through the
 * schemas they reference: each operation's parameters, request body and every response, error
 * responses and a response envelope that `unwrap_response_fields` removes included (D113, fix
 * round 2: a model reached only that way stays written in Go, as before D113).
 *
 * @param spec - the spec.
 * @param operationPointers - each bound method's operation, as `IMethodModel.specPointer` spells it.
 * @returns the references, as written; a lookup only, never iterated (P3).
 */
export function listOperationReferences(
  spec: ISpecDocument,
  operationPointers: readonly string[],
): ReadonlySet<string> {
  const root = spec.bundledDocument;
  const reached = new Set<string>();
  const pending: string[] = [];
  operationPointers.forEach((pointer) => {
    collectReferences(findNode(root, pointer), pending);
  });
  for (let reference = pending.pop(); reference !== undefined; reference = pending.pop()) {
    if (!reached.has(reference)) {
      reached.add(reference);
      collectReferences(findNode(root, reference), pending);
    }
  }
  return reached;
}
