import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { Language, type Node, Parser } from 'web-tree-sitter';

import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { ITree, ITreeRoot } from '../interfaces/i-tree.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';

/** The kind of an import spec: the one kind {@link GoMergeGrammar.isImport} accepts. */
const importKind = 'import';

/** The node types whose spans grow over the comments around them, as Go doc comments attach. */
const commentType = 'comment';

/** A parse whose declarations were read before its WASM tree was freed. */
export class GoMergeTree implements ITree {
  /**
   * @param rootNode - reports whether the parse failed.
   * @param declarations - the declarations found, in source order; empty for a failed parse.
   */
  constructor(
    readonly rootNode: ITreeRoot,
    readonly declarations: readonly IMergeDeclaration[],
  ) {}
}

/**
 * Reads the declarations of one parsed Go file: the top-level declarations, the specs of an
 * import block and of a parenthesised type block, and the fields and methods of a struct or
 * interface type.
 */
class GoDeclarationReader {
  readonly declarations: IMergeDeclaration[] = [];

  /**
   * @param source - the text that was parsed, which every span indexes.
   */
  constructor(private readonly source: string) {}

  /**
   * Reads the file's top-level declarations and their members.
   *
   * @param sourceFile - the parse's root node.
   */
  readFile(sourceFile: Node): void {
    for (const node of sourceFile.namedChildren) {
      if (node.type === 'import_declaration') {
        this.readImports(node, sourceFile.namedChildren);
      } else if (node.type === 'type_declaration') {
        this.readTypes(node, sourceFile.namedChildren);
      } else {
        const identity = this.identifyTopLevel(node);
        this.declareIfNamed(node, sourceFile.namedChildren, identity);
      }
    }
  }

  /**
   * Names a function, a method, or a const or var declaration; a const or var block is one
   * declaration, because inserting a spec into it shifts the `iota` of the specs after it.
   *
   * @param node - a top-level node.
   * @returns its kind and name; or `null` for a node that is not a declaration.
   */
  private identifyTopLevel(node: Node): [string, string] | null {
    const name = node.childForFieldName('name')?.text ?? '';
    switch (node.type) {
      case 'function_declaration':
        return ['func', name];
      case 'method_declaration':
        return ['method', `${this.readReceiverType(node)}.${name}`];
      case 'const_declaration':
      case 'var_declaration':
        return [node.type.slice(0, node.type.indexOf('_')), this.nameBlock(node)];
      default:
        return null;
    }
  }

  /**
   * Reads an import declaration and its specs, each keyed by its path.
   *
   * @param node - the import declaration.
   * @param siblings - the nodes it sits among.
   */
  private readImports(node: Node, siblings: readonly Node[]): void {
    this.declare(node, siblings, ['importBlock', 'import'], 'import');
    const list = node.namedChildren.find((child) => child.type === 'import_spec_list');
    const specs = list?.namedChildren ?? node.namedChildren;
    for (const spec of specs.filter((child) => child.type === 'import_spec')) {
      const path = spec.childForFieldName('path')?.text ?? '';
      this.declare(spec, specs, [importKind, path], `import ${path}`);
    }
  }

  /**
   * Reads a type declaration: one spec, declared over the whole declaration, or a parenthesised
   * block whose specs are its members; each spec's fields or methods are its members.
   *
   * @param node - the type declaration.
   * @param siblings - the nodes it sits among.
   */
  private readTypes(node: Node, siblings: readonly Node[]): void {
    const specs = node.namedChildren.filter((child) => child.type !== commentType);
    const [first] = specs;
    if (first === undefined) {
      return;
    }
    const isBlock = node.children.some((child) => child.type === '(');
    if (isBlock) {
      this.declareNamed(node, siblings, ['typeBlock', `(${this.readName(first)})`]);
    }
    for (const spec of specs) {
      this.declareNamed(isBlock ? spec : node, isBlock ? node.namedChildren : siblings, [
        'type',
        this.readName(spec),
      ]);
      this.readMembers(spec.childForFieldName('type'));
    }
  }

  /**
   * Reads the fields of a struct type or the elements of an interface type.
   *
   * @param type - a type spec's type, if it has one.
   */
  private readMembers(type: Node | null): void {
    const list =
      type?.type === 'struct_type'
        ? type.namedChildren.find((child) => child.type === 'field_declaration_list')
        : type;
    if (
      list === undefined ||
      list === null ||
      !['field_declaration_list', 'interface_type'].includes(list.type)
    ) {
      return;
    }
    for (const member of list.namedChildren) {
      this.declareIfNamed(member, list.namedChildren, this.identifyMember(member));
    }
  }

  /**
   * Names a struct field (by its names, or by its type when embedded) or an interface element.
   *
   * @param member - a node of a field list or an interface type.
   * @returns its kind and name; or `null` for a comment.
   */
  private identifyMember(member: Node): [string, string] | null {
    const names = member.childrenForFieldName('name').map((name) => name.text);
    switch (member.type) {
      case 'field_declaration':
        return [
          'field',
          names.length === 0 ? (member.childForFieldName('type')?.text ?? '') : names.join(', '),
        ];
      case 'method_elem':
        return ['method', names.join(', ')];
      case 'type_elem':
        return ['embed', member.text];
      default:
        return null;
    }
  }

  /**
   * Declares a node keyed by its kind and name, when it has them.
   *
   * @param node - the node.
   * @param siblings - the nodes it sits among.
   * @param identity - its kind and name; or `null` for a node that is not a declaration.
   */
  private declareIfNamed(
    node: Node,
    siblings: readonly Node[],
    identity: [string, string] | null,
  ): void {
    if (identity !== null) {
      this.declareNamed(node, siblings, identity);
    }
  }

  /**
   * Declares a node keyed `<kind> <name>`.
   *
   * @param node - the node.
   * @param siblings - the nodes it sits among.
   * @param identity - its kind and name.
   */
  private declareNamed(node: Node, siblings: readonly Node[], identity: [string, string]): void {
    this.declare(node, siblings, identity, identity.join(' '));
  }

  /**
   * Declares a node, its span grown back over the comment lines directly above it (no blank line
   * between) and forward over a comment that ends its last line, so a doc or trailing comment
   * moves with its declaration.
   *
   * @param node - the node.
   * @param siblings - the nodes it sits among, comments included.
   * @param identity - its kind and name.
   * @param key - its key.
   */
  private declare(
    node: Node,
    siblings: readonly Node[],
    identity: [string, string],
    key: string,
  ): void {
    const [kind, name] = identity;
    let index = siblings.findIndex((sibling) => sibling.equals(node));
    let start = node;
    while (this.isDocAbove(siblings[index - 1], start)) {
      index -= 1;
      start = siblings[index] ?? start;
    }
    const after = siblings[siblings.findIndex((sibling) => sibling.equals(node)) + 1];
    const isTrailing =
      after?.type === commentType && after.startPosition.row === node.endPosition.row;
    const end = isTrailing ? after.endIndex : node.endIndex;
    this.declarations.push({ key, kind, name, start: start.startIndex, end });
  }

  /**
   * Tells whether a node is a comment on the line directly above another, alone on its line.
   *
   * @param candidate - the node before, if any.
   * @param below - the node it may document.
   * @returns whether it is that comment.
   */
  private isDocAbove(candidate: Node | undefined, below: Node): boolean {
    if (
      candidate?.type !== commentType ||
      candidate.endPosition.row !== below.startPosition.row - 1
    ) {
      return false;
    }
    const lineStart = this.source.lastIndexOf('\n', candidate.startIndex - 1) + 1;
    return this.source.slice(lineStart, candidate.startIndex).trim() === '';
  }

  /**
   * Names a const or var declaration by its first spec's names; a blank identifier by the spec's
   * text, since several `var _ …` assertions may stand side by side.
   *
   * @param node - the declaration.
   * @returns `X` for one spec, `(X)` for a parenthesised block.
   */
  private nameBlock(node: Node): string {
    const specs = node.namedChildren.filter((child) => child.type !== commentType);
    const first = specs[0];
    const names =
      first
        ?.childrenForFieldName('name')
        .map((name) => name.text)
        .join(', ') ?? '';
    const name = names === '_' ? (first?.text ?? '') : names;
    return node.children.some((child) => child.type === '(') ? `(${name})` : name;
  }

  /**
   * Reads a type spec's name.
   *
   * @param spec - the spec.
   * @returns its name.
   */
  private readName(spec: Node): string {
    return spec.childForFieldName('name')?.text ?? '';
  }

  /**
   * Reads a method's receiver type, without its pointer or type arguments: `(c *Box[T])` is `Box`.
   *
   * @param method - the method declaration.
   * @returns the receiver's base type name.
   */
  private readReceiverType(method: Node): string {
    const receiver = method.childForFieldName('receiver')?.namedChildren[0];
    const type = this.unwrapReceiverType(receiver?.childForFieldName('type') ?? null);
    return (type?.type === 'generic_type' ? type.childForFieldName('type') : type)?.text ?? '';
  }

  /**
   * Strips a receiver type's pointers and parentheses: `*(Box)` is `Box`.
   *
   * @param type - the receiver's type, if it has one.
   * @returns the type inside them.
   */
  private unwrapReceiverType(type: Node | null): Node | null {
    let inner = type;
    while (inner !== null && ['pointer_type', 'parenthesized_type'].includes(inner.type)) {
      inner = inner.namedChildren[0] ?? null;
    }
    return inner;
  }
}

/**
 * The Go grammar of the AST merge (F37, M6 task 563), over the pinned `tree-sitter-go` WASM.
 *
 * @remarks
 * - Functions are keyed by name and methods by receiver type and name (`method Client.Get`), so a
 *   custom method merges beside generated ones. Two `init` functions share a key, so such a file is
 *   left for the conflict review.
 * - Each import spec is an import keyed by its path, nested in its import declaration, so the
 *   imports each side added are unioned. The splice does not sort them: the Go merge formats the
 *   result with gofmt afterwards (`GoAstMergeService`).
 * - Struct fields and interface elements are members of their type. A const or var block is one
 *   declaration (`iota`).
 * - A declaration's span covers its doc comment and its trailing comment.
 * - Each parse is read into declarations at once and its WASM tree freed, so nothing leaks.
 */
export class GoMergeGrammar implements IMergeGrammar<GoMergeTree> {
  readonly language = 'Go';

  /**
   * @param parser - a parser set to the Go language.
   */
  private constructor(private readonly parser: Parser) {}

  /**
   * Loads the pinned Go grammar WASM.
   *
   * @returns the grammar, ready to parse synchronously.
   */
  static async load(): Promise<GoMergeGrammar> {
    await Parser.init();
    const packagePath = createRequire(import.meta.url).resolve('tree-sitter-go/package.json');
    const language = await Language.load(
      await readFile(join(dirname(packagePath), 'tree-sitter-go.wasm')),
    );
    const parser = new Parser();
    parser.setLanguage(language);
    return new GoMergeGrammar(parser);
  }

  /**
   * Parses a Go file and reads its declarations.
   *
   * @param source - the file's text.
   * @returns the parse; one whose root reports an error when the parser gives no tree or the tree
   *   holds an `ERROR` or a missing node.
   */
  parse(source: string): GoMergeTree {
    const tree = this.parser.parse(source);
    if (tree === null) {
      return new GoMergeTree({ hasError: true }, []);
    }
    try {
      const { rootNode } = tree;
      if (rootNode.hasError) {
        return new GoMergeTree({ hasError: true }, []);
      }
      const reader = new GoDeclarationReader(source);
      reader.readFile(rootNode);
      return new GoMergeTree({ hasError: false }, reader.declarations);
    } finally {
      tree.delete();
    }
  }

  /**
   * Lists the parse's declarations.
   *
   * @param tree - a parse.
   * @returns its declarations.
   */
  listDeclarations(tree: GoMergeTree): IMergeDeclaration[] {
    return [...tree.declarations];
  }

  /**
   * Tells an import spec.
   *
   * @param declaration - a declaration.
   * @returns whether it is an import spec (not the import declaration around it).
   */
  isImport(declaration: IMergeDeclaration): boolean {
    return declaration.kind === importKind;
  }
}
