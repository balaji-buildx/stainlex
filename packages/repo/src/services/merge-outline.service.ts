import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeOutlineContext } from '../interfaces/i-merge-outline-context.js';
import type { ITree } from '../interfaces/i-tree.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';

/**
 * Delimits a marker in an order signature. A file that holds it is refused (`buildOutline`), so a
 * signature can never confuse a marker with text.
 */
const markerDelimiter = '\u0000';

/**
 * Turns a source file into the outline the AST merge compares 3-way, and reads the texts it
 * compares (F37).
 *
 * @remarks
 * The outline is the file as a tree of declarations, nested by span. Every comparison is
 * byte-exact against the original text, whitespace included, because whitespace is meaning in
 * some languages (Python's indentation).
 */
export class MergeOutlineService {
  /**
   * Parses a file and nests its declarations by span.
   *
   * @param grammar - the file's language.
   * @param source - the file's text.
   * @returns the outline's root, the whole file; or `null` when the file holds a NUL character, does
   *   not parse cleanly, two declarations overlap without nesting, or two siblings share a key,
   *   because then declarations cannot be matched without guessing.
   */
  buildOutline<TTree extends ITree>(
    grammar: IMergeGrammar<TTree>,
    source: string,
  ): IMergeNode | null {
    if (source.includes(markerDelimiter)) {
      return null;
    }
    const tree = grammar.parse(source);
    if (tree.rootNode.hasError) {
      return null;
    }
    const root: IMergeDeclaration = {
      key: '',
      kind: 'file',
      name: '',
      start: 0,
      end: source.length,
    };
    const declarations = [...grammar.listDeclarations(tree)].sort((left, right) =>
      left.start === right.start ? right.end - left.end : left.start - right.start,
    );
    const membersOf = this.nestBySpan(root, declarations);
    if (membersOf === null) {
      return null;
    }
    const imports = new Set(declarations.filter((declaration) => grammar.isImport(declaration)));
    return this.placeNode({ source, membersOf, imports }, root, 0, '');
  }

  /**
   * Reads a declaration's text, without the whitespace before it.
   *
   * @param node - the declaration.
   * @returns its text.
   */
  readText(node: IMergeNode): string {
    return node.source.slice(node.declaration.start, node.declaration.end);
  }

  /**
   * Reads a declaration's unit: its text and the whitespace before it.
   *
   * @param node - the declaration.
   * @returns the unit's text.
   */
  readUnit(node: IMergeNode): string {
    return node.source.slice(node.unitStart, node.declaration.end);
  }

  /**
   * Reads the whitespace before a declaration.
   *
   * @param node - the declaration.
   * @returns the whitespace.
   */
  readLead(node: IMergeNode): string {
    return node.source.slice(node.unitStart, node.declaration.start);
  }

  /**
   * Builds a declaration's order signature: its own text, with each member's unit replaced by its
   * marker when `markers` names one, and left out otherwise. Two signatures are equal exactly when
   * the text outside the members, and the order of the marked members within it, are the same.
   *
   * @param node - the declaration, or the root for the file.
   * @param markers - the marker of each member whose place counts, by key; empty for the text
   *   outside members alone.
   * @returns the signature.
   */
  readSignature(node: IMergeNode, markers: ReadonlyMap<string, string>): string {
    let signature = '';
    let cursor = node.declaration.start;
    for (const member of node.children) {
      const marker = markers.get(member.declaration.key);
      signature += node.source.slice(cursor, member.unitStart);
      signature += marker === undefined ? '' : `${markerDelimiter}${marker}${markerDelimiter}`;
      cursor = member.declaration.end;
    }
    return signature + node.source.slice(cursor, node.declaration.end);
  }

  /**
   * Reads the text outside members between two members of a declaration, leaving out the units of
   * the members in between.
   *
   * @param node - the declaration, or the root for the file.
   * @param from - the first member's index; `-1` for the declaration's own start.
   * @param to - the last member's index; the member count for the declaration's own end.
   * @returns the text between them, without any unit.
   */
  readGapsBetween(node: IMergeNode, from: number, to: number): string {
    let gaps = '';
    for (let index = from; index < to; index += 1) {
      const gapStart = node.children[index]?.declaration.end ?? node.declaration.start;
      const gapEnd = node.children[index + 1]?.unitStart ?? node.declaration.end;
      gaps += node.source.slice(gapStart, gapEnd);
    }
    return gaps;
  }

  /**
   * Indexes a declaration's members by key.
   *
   * @param node - the declaration, or `undefined` for one a side does not have.
   * @returns the members by key; empty for an absent declaration.
   */
  indexMembers(node: IMergeNode | undefined): ReadonlyMap<string, IMergeNode> {
    return new Map((node?.children ?? []).map((member) => [member.declaration.key, member]));
  }

  /**
   * Finds each declaration's container: the innermost open declaration whose span holds it.
   *
   * @param root - the whole file.
   * @param declarations - the declarations, by start, longest first on a tie.
   * @returns each container's members in order, keyed by the container; or `null` when two spans
   *   overlap without one holding the other.
   */
  private nestBySpan(
    root: IMergeDeclaration,
    declarations: readonly IMergeDeclaration[],
  ): Map<IMergeDeclaration, IMergeDeclaration[]> | null {
    const membersOf = new Map<IMergeDeclaration, IMergeDeclaration[]>([[root, []]]);
    const open: IMergeDeclaration[] = [];
    for (const declaration of declarations) {
      while ((open.at(-1)?.end ?? Number.POSITIVE_INFINITY) <= declaration.start) {
        open.pop();
      }
      const container = open.at(-1) ?? root;
      if (declaration.end > container.end) {
        return null;
      }
      membersOf.get(container)?.push(declaration);
      membersOf.set(declaration, []);
      open.push(declaration);
    }
    return membersOf;
  }

  /**
   * Places a declaration and, recursively, its members.
   *
   * @param context - the file, the members found for each declaration, and the imports.
   * @param declaration - the declaration.
   * @param floor - where its unit may start at the earliest: the previous sibling's end, or the
   *   container's start.
   * @param container - the container's qualified name; empty at the top level.
   * @returns the node; or `null` when two members of one declaration share a key.
   */
  private placeNode(
    context: IMergeOutlineContext,
    declaration: IMergeDeclaration,
    floor: number,
    container: string,
  ): IMergeNode | null {
    const qualifiedName = container === '' ? declaration.name : `${container}.${declaration.name}`;
    const children: IMergeNode[] = [];
    let memberFloor = declaration.start;
    for (const member of context.membersOf.get(declaration) ?? []) {
      const child = this.placeNode(context, member, memberFloor, qualifiedName);
      if (child === null) {
        return null;
      }
      children.push(child);
      memberFloor = member.end;
    }
    if (new Set(children.map((child) => child.declaration.key)).size !== children.length) {
      return null;
    }
    return {
      declaration,
      source: context.source,
      unitStart: this.findUnitStart(context.source, declaration.start, floor),
      isImport: context.imports.has(declaration),
      qualifiedName,
      children,
    };
  }

  /**
   * Walks back from a declaration over the whitespace before it.
   *
   * @param source - the file's text.
   * @param start - the declaration's start.
   * @param floor - the earliest index the walk may reach.
   * @returns the unit's start.
   */
  private findUnitStart(source: string, start: number, floor: number): number {
    let unitStart = start;
    while (unitStart > floor && /\s/u.test(source.charAt(unitStart - 1))) {
      unitStart -= 1;
    }
    return unitStart;
  }
}
