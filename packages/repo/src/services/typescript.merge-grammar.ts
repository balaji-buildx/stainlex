import type { Node } from 'web-tree-sitter';

import type { IDeclarationShape } from '../interfaces/i-declaration-shape.js';
import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import type { IShapedNode } from '../interfaces/i-shaped-node.js';
import { TreeSitterMergeGrammar } from './tree-sitter.merge-grammar.js';

/** Kinds that import: an `import`, and an `export … from '…'` re-export. */
const importKinds: ReadonlySet<string> = new Set(['import', 'export-from']);

/** Top-level node types that declare one named thing, by the kind the merge gives it. */
const namedKinds: ReadonlyMap<string, string> = new Map([
  ['function_declaration', 'function'],
  ['generator_function_declaration', 'function'],
  ['function_signature', 'function'],
  ['class_declaration', 'class'],
  ['abstract_class_declaration', 'class'],
  ['interface_declaration', 'interface'],
  ['type_alias_declaration', 'type'],
  ['enum_declaration', 'enum'],
  ['internal_module', 'namespace'],
  ['module', 'module'],
]);

/** Class member node types, by the kind the merge gives them. */
const memberKinds: ReadonlyMap<string, string> = new Map([
  ['method_definition', 'method'],
  ['method_signature', 'method'],
  ['abstract_method_signature', 'method'],
  ['public_field_definition', 'field'],
]);

/** Node types that are overload signatures, continued by the next declaration of their key. */
const signatureTypes: ReadonlySet<string> = new Set([
  'function_signature',
  'method_signature',
  'abstract_method_signature',
]);

/** Node types that belong to the declaration after them: a comment or a decorator above it. */
const leadingTypes: ReadonlySet<string> = new Set(['comment', 'decorator']);

/** Punctuation that ends a member, taken into its span, or else left as text between members. */
const separatorTypes: ReadonlySet<string> = new Set([';', ',']);

/** Member modifiers that let two members share a name, kept in the key. */
const keyModifiers: readonly string[] = ['static', 'get', 'set'];

/**
 * The TypeScript and JavaScript merge grammar (F37, M6 task 561): `tree-sitter-typescript`'s
 * TypeScript WASM grammar, and the rule that splits a file into the declarations the AST merge
 * matches 3-way. Stainlex's own rules, UNCONFIRMED against Stainless.
 *
 * @remarks
 * - **Declarations** are the top-level functions, classes, interfaces, type aliases, enums,
 *   namespaces, modules, `const`/`let`/`var` statements whose declarators are all plain names, and
 *   `export default`, each with its `export` or `declare`. Only classes have members: methods and
 *   fields. Interfaces, enums and namespaces are compared whole.
 * - **Spans** take in the comments and decorators directly above a declaration (each starting its
 *   own line, with no blank line before the declaration), so a JSDoc travels with its
 *   declaration; a file header set off by a blank line does not. A member's span takes in the `;`
 *   or `,` right after it.
 * - **Keys** are the kind and the name, with `static`, `get` or `set`: a getter and its setter are
 *   two members. Consecutive overload signatures and the implementation after them, of one key,
 *   are one declaration.
 * - **Imports** are keyed by module: `import <module>`, `import type <module>`, and likewise
 *   `export-from <module>` for a re-export. Two sides adding different names to one import is a
 *   conflict, never two imports of the same name; a file importing one module twice the same way
 *   is left unresolved.
 */
export class TypeScriptMergeGrammar extends TreeSitterMergeGrammar {
  /**
   * Where the AST merge gets this grammar: TypeScript and JavaScript files. JSX (`.tsx`, `.jsx`) is
   * left out, because this WASM grammar does not parse it; such a conflict goes to review.
   */
  static readonly source: IMergeGrammarSource = {
    extensions: ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'],
    load: () => TypeScriptMergeGrammar.load(),
  };

  readonly language = 'TypeScript';

  /**
   * Loads `tree-sitter-typescript`'s TypeScript grammar from its pinned WASM file.
   *
   * @returns the grammar, ready to parse.
   */
  static async load(): Promise<TypeScriptMergeGrammar> {
    const language = await TreeSitterMergeGrammar.loadLanguage(
      'tree-sitter-typescript',
      'tree-sitter-typescript.wasm',
    );
    return new TypeScriptMergeGrammar(language);
  }

  /**
   * Tells an import or a re-export from any other declaration.
   *
   * @param declaration - a declaration this grammar listed.
   * @returns whether it is an `import` or an `export … from '…'`.
   */
  isImport(declaration: IMergeDeclaration): boolean {
    return importKinds.has(declaration.kind);
  }

  /**
   * Reads the file's declarations and its classes' members.
   *
   * @param root - the program node.
   * @param source - the file's text.
   * @returns the declarations, containers before their members.
   */
  protected collectDeclarations(root: Node, source: string): IMergeDeclaration[] {
    return this.listScope(root, source, (node) => this.describeTopLevel(node));
  }

  /**
   * Lists the declarations among a node's children, grouping overloads, and recursively the
   * members of each class.
   *
   * @param scope - the program or a class body.
   * @param source - the file's text.
   * @param describe - reads a child as a declaration, or `null` for anything else.
   * @returns the declarations, each container before its members.
   */
  private listScope(
    scope: Node,
    source: string,
    describe: (node: Node) => IDeclarationShape | null,
  ): IMergeDeclaration[] {
    const siblings: IMergeDeclaration[] = [];
    const members: IMergeDeclaration[] = [];
    for (const { node, shape, leadStart, followsSignature } of this.readShapes(
      scope,
      source,
      describe,
    )) {
      const declaration = this.spanDeclaration(node, shape, source, leadStart);
      const previous = siblings.at(-1);
      if (followsSignature && previous?.key === declaration.key) {
        siblings[siblings.length - 1] = { ...previous, end: declaration.end };
      } else {
        siblings.push(declaration);
      }
      if (shape.body !== null) {
        members.push(...this.listScope(shape.body, source, (child) => this.describeMember(child)));
      }
    }
    return [...siblings, ...members];
  }

  /**
   * Reads the children of a scope that declare something, each with the comments and decorators
   * above it and whether it continues an overload signature.
   *
   * @param scope - the program or a class body.
   * @param source - the file's text.
   * @param describe - reads a child as a declaration, or `null` for anything else.
   * @returns the declaring children, in order. A `;` or `,` between members is skipped.
   */
  private readShapes(
    scope: Node,
    source: string,
    describe: (node: Node) => IDeclarationShape | null,
  ): IShapedNode[] {
    const shaped: IShapedNode[] = [];
    let leadStart: number | null = null;
    let previousShape: IDeclarationShape | null = null;
    for (const child of scope.children) {
      const shape = separatorTypes.has(child.type) && !child.isNamed ? undefined : describe(child);
      if (shape === null) {
        leadStart = this.extendLead(child, source, leadStart);
        previousShape = leadingTypes.has(child.type) ? previousShape : null;
      } else if (shape !== undefined) {
        const followsSignature = previousShape?.isSignature === true;
        shaped.push({ node: child, shape, leadStart, followsSignature });
        [leadStart, previousShape] = [null, shape];
      }
    }
    return shaped;
  }

  /**
   * Carries the start of the comments and decorators above the next declaration past one child
   * that is not a declaration.
   *
   * @param child - the child.
   * @param source - the file's text.
   * @param leadStart - where the run of comments and decorators before it starts, or `null`.
   * @returns where the run starts after it: unchanged when the child continues it, the child's start
   *   when it begins its own line after a blank line or with no run, `null` when it is anything but
   *   a comment or decorator, or a comment trailing a line.
   */
  private extendLead(child: Node, source: string, leadStart: number | null): number | null {
    if (!leadingTypes.has(child.type)) {
      return null;
    }
    const lineStart = source.lastIndexOf('\n', child.startIndex - 1) + 1;
    if (source.slice(lineStart, child.startIndex).trim() !== '') {
      return null;
    }
    const isContinuing = leadStart !== null && !this.hasBlankLine(source, child.startIndex);
    return isContinuing ? leadStart : child.startIndex;
  }

  /**
   * Builds a declaration's span: from the comments and decorators above it, through a `;` or `,`
   * right after it.
   *
   * @param node - the declaration's node.
   * @param shape - its kind and name.
   * @param source - the file's text.
   * @param leadStart - where the comments and decorators above it start, or `null`.
   * @returns the declaration.
   */
  private spanDeclaration(
    node: Node,
    shape: IDeclarationShape,
    source: string,
    leadStart: number | null,
  ): IMergeDeclaration {
    const isLeadAttached = leadStart !== null && !this.hasBlankLine(source, node.startIndex);
    const separator = node.nextSibling;
    const isSeparated =
      separator !== null &&
      !separator.isNamed &&
      separatorTypes.has(separator.type) &&
      separator.startIndex === node.endIndex;
    return {
      key: `${shape.kind} ${shape.name}`,
      kind: shape.kind,
      name: shape.name,
      start: isLeadAttached ? leadStart : node.startIndex,
      end: isSeparated ? separator.endIndex : node.endIndex,
    };
  }

  /**
   * Tells whether a blank line comes right before an index: the whitespace before it holds two
   * line breaks.
   *
   * @param source - the file's text.
   * @param index - where the next node starts.
   * @returns whether a blank line separates it from what comes before.
   */
  private hasBlankLine(source: string, index: number): boolean {
    let lineBreaks = 0;
    let position = index - 1;
    while (position >= 0 && /\s/u.test(source.charAt(position))) {
      lineBreaks += source.charAt(position) === '\n' ? 1 : 0;
      position -= 1;
    }
    return lineBreaks > 1;
  }

  /**
   * Reads a top-level node as a declaration.
   *
   * @param node - a child of the program.
   * @returns its kind and name; `null` for a statement, a comment, or an `export { … }` list.
   */
  private describeTopLevel(node: Node): IDeclarationShape | null {
    switch (node.type) {
      case 'import_statement':
        return this.describeModuleReference(node, 'import');
      case 'export_statement':
        return this.describeExport(node);
      case 'ambient_declaration':
        return this.describeInner(node.namedChildren.find((child) => child.type !== 'comment'));
      default:
        return this.describeInner(node);
    }
  }

  /**
   * Reads an `export` statement: a re-export, a declaration it exports, or `export default`.
   *
   * @param node - the `export_statement`.
   * @returns its kind and name; `null` for an `export { … }` list.
   */
  private describeExport(node: Node): IDeclarationShape | null {
    if (node.childForFieldName('source') !== null) {
      return this.describeModuleReference(node, 'export-from');
    }
    const declaration = node.childForFieldName('declaration');
    if (declaration !== null) {
      return this.describeTopLevel(declaration);
    }
    const isDefault = node.children.some((child) => child.type === 'default');
    return isDefault ? { kind: 'default', name: 'default', isSignature: false, body: null } : null;
  }

  /**
   * Reads an import or a re-export, keyed by its module and whether it is type-only.
   *
   * @param node - the `import_statement` or `export_statement`.
   * @param kind - `import` or `export-from`.
   * @returns its kind and name; `null` for an `import x = require(…)`, which names no module field.
   */
  private describeModuleReference(node: Node, kind: string): IDeclarationShape | null {
    const module = node.childForFieldName('source');
    if (module === null) {
      return null;
    }
    const isTypeOnly = node.children.some((child) => child.type === 'type');
    const name = isTypeOnly ? `type ${module.text}` : module.text;
    return { kind, name, isSignature: false, body: null };
  }

  /**
   * Reads a node that declares something by its own type, or a variable statement.
   *
   * @param node - the node, or `undefined` for an empty `declare`.
   * @returns its kind and name; `null` when it declares nothing the merge matches.
   */
  private describeInner(node: Node | undefined): IDeclarationShape | null {
    if (node === undefined) {
      return null;
    }
    if (node.type === 'lexical_declaration' || node.type === 'variable_declaration') {
      return this.describeVariables(node);
    }
    const kind = namedKinds.get(node.type);
    const name = node.childForFieldName('name')?.text;
    if (kind === undefined || name === undefined) {
      return null;
    }
    const body = kind === 'class' ? node.childForFieldName('body') : null;
    return { kind, name, isSignature: signatureTypes.has(node.type), body };
  }

  /**
   * Reads a `const`, `let` or `var` statement, named by its declarators.
   *
   * @param node - the statement.
   * @returns its kind and the declarators' names joined with `,`; `null` when one destructures.
   */
  private describeVariables(node: Node): IDeclarationShape | null {
    const names = node.namedChildren
      .filter((child) => child.type === 'variable_declarator')
      .map((declarator) => declarator.childForFieldName('name'));
    if (names.length === 0 || names.some((name) => name?.type !== 'identifier')) {
      return null;
    }
    const name = names.map((identifier) => identifier?.text).join(',');
    return { kind: 'variable', name, isSignature: false, body: null };
  }

  /**
   * Reads a class member as a declaration.
   *
   * @param node - a child of the class body.
   * @returns its kind and name, with `static`, `get` or `set` before the name; `null` for a static
   *   block, an index signature, a comment or punctuation.
   */
  private describeMember(node: Node): IDeclarationShape | null {
    const kind = memberKinds.get(node.type);
    const name = node.childForFieldName('name')?.text;
    if (kind === undefined || name === undefined) {
      return null;
    }
    const modifiers = node.children
      .map((child) => child.type)
      .filter((type) => keyModifiers.includes(type));
    return {
      kind,
      name: [...modifiers, name].join(' '),
      isSignature: signatureTypes.has(node.type),
      body: null,
    };
  }
}
