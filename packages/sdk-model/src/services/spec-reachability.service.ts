import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { IExtensionScanContext } from '../interfaces/i-extension-scan-context.js';

/** The prefix of a `$ref` that points into the same document. */
const localReferencePrefix = '#';

/**
 * Finds the parts of a spec that a generated target writes: everything under a configured method
 * operation, a declared model or an unwrapped webhook operation, and everything those `$ref`.
 *
 * @remarks
 * Judged from the raw bundled document by pointer, without the SDK model, so an extension on a
 * schema nobody references (a component left over in the spec) is told apart from one a method
 * returns.
 */
export class SpecReachabilityService {
  /**
   * @param specPointerService - writes and reads JSON pointers.
   */
  constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Lists the pointers of every written subtree.
   *
   * @param document - the bundled spec, which `$ref`s are followed in.
   * @param context - the endpoints and models a generated target writes.
   * @returns the pointer of each written root: the bound operations, the parameters of their path
   *   items, the declared models, the unwrapped webhook operations (F17), and every local `$ref`
   *   target found beneath them, transitively. A
   *   node is written when its pointer or an ancestor's is in the set.
   */
  listWrittenRoots(document: IJsonObject, context: IExtensionScanContext): ReadonlySet<string> {
    return this.listReachedPointers(
      document,
      [
        ...context.writtenEndpoints.flatMap(({ path, httpMethod }) => [
          this.specPointerService.format(['paths', path, httpMethod]),
          this.specPointerService.format(['paths', path, 'parameters']),
        ]),
        ...context.writtenModelReferences.map((reference) => this.toPointer(reference)),
        ...context.writtenWebhookOperations,
      ],
      new Set(),
    );
  }

  /**
   * Lists the pointers of some roots and of every local `$ref` target found beneath them,
   * transitively, in the order they are reached.
   *
   * @param document - the bundled spec, which `$ref`s are followed in.
   * @param rootPointers - the pointers to start from.
   * @param stopPointers - targets that are listed when reached but not entered, such as declared
   *   models when what a method uses directly is wanted.
   * @returns the roots and the targets reached, each once.
   */
  listReachedPointers(
    document: IJsonObject,
    rootPointers: readonly string[],
    stopPointers: ReadonlySet<string>,
  ): ReadonlySet<string> {
    const queue = [...rootPointers];
    const reached = new Set<string>();
    for (let pointer = queue.shift(); pointer !== undefined; pointer = queue.shift()) {
      if (!reached.has(pointer)) {
        reached.add(pointer);
        if (!stopPointers.has(pointer)) {
          queue.push(...this.listReferencePointers(this.resolve(document, pointer)));
        }
      }
    }
    return reached;
  }

  /**
   * Tells whether a node is written.
   *
   * @param roots - the set `listWrittenRoots` returned.
   * @param pointer - the node's JSON pointer.
   * @returns `true` when the node or an ancestor is a written root.
   */
  isWritten(roots: ReadonlySet<string>, pointer: string): boolean {
    let candidate = pointer;
    while (candidate !== '') {
      if (roots.has(candidate)) {
        return true;
      }
      candidate = candidate.slice(0, candidate.lastIndexOf('/'));
    }
    return false;
  }

  /** The JSON pointer a canonical model reference names, as written: it is built, not encoded. */
  private toPointer(reference: string): string {
    return reference.startsWith(localReferencePrefix)
      ? reference.slice(localReferencePrefix.length)
      : reference;
  }

  /**
   * The JSON pointer a `$ref` read from the document names: its fragment, percent-decoded as a URI
   * fragment is. A fragment that does not decode (`#/a/100%`) is kept as written.
   */
  private toDocumentPointer(reference: string): string {
    const fragment = this.toPointer(reference);
    try {
      return decodeURIComponent(fragment);
    } catch {
      return fragment;
    }
  }

  /** Follows a pointer into the document; `undefined` when nothing is there. */
  private resolve(document: IJsonObject, pointer: string): JsonValue | undefined {
    let node: JsonValue | undefined = document;
    for (const segment of this.specPointerService.parse(pointer) ?? []) {
      node =
        typeof node === 'object' && node !== null
          ? Object.entries(node).find(([key]) => key === segment)?.[1]
          : undefined;
    }
    return node;
  }

  /** Lists the pointer of every local `$ref` beneath a node. */
  private listReferencePointers(node: JsonValue | undefined): string[] {
    if (typeof node !== 'object' || node === null) {
      return [];
    }
    return Object.entries(node).flatMap(([key, child]) =>
      key === '$ref' && typeof child === 'string' && child.startsWith('#/')
        ? [this.toDocumentPointer(child)]
        : this.listReferencePointers(child),
    );
  }
}
