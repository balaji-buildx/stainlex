import type { Node } from 'web-tree-sitter';

import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';

/** The declaration kind of each Python definition node. */
const definitionKinds: ReadonlyMap<string, string> = new Map([
  ['function_definition', 'function'],
  ['class_definition', 'class'],
]);

/** The import statements; `from __future__ import …` is one too, keyed `from __future__`. */
const importNodeTypes: ReadonlySet<string> = new Set([
  'import_statement',
  'import_from_statement',
  'future_import_statement',
]);

/** The kind the grammar gives an import, which `isImport` tells apart. */
export const pythonImportKind = 'import';

/**
 * The name of a scope's docstring (its first statement, when that is a string alone). It is a
 * declaration, so a generated docstring edit does not change the class header or the module text
 * that custom members are placed beside.
 */
const docstringName = '__doc__';

/** The module-level name whose list of strings is a set-valued declaration. */
const exportsName = '__all__';

/** The list node types `__all__` may be assigned. */
const exportsListTypes: ReadonlySet<string> = new Set(['list', 'tuple']);

/**
 * Reads the declarations of a Python file from its web-tree-sitter tree, for the Python merge
 * grammar (F37, the AST merge).
 *
 * @remarks
 * Only a scope's own statements are read: the module's, and a class body's, recursively. Nothing
 * under `if`, `try`, `with` or a function body is a declaration, so it stays text outside
 * declarations. The rules, all stainlex-own and UNCONFIRMED against Stainless:
 * - a function or class is keyed by kind and name, and its span holds its decorators;
 * - a contiguous run of same-named functions (`@overload` stubs and their implementation, a property
 *   and its setter) is one declaration, so siblings never share a key;
 * - `x = …` and `x: T` with a plain name are variables; a string statement on the next line (an
 *   attribute docstring) belongs to the variable;
 * - an import is keyed by what it imports from: `from m import …` by `m` alone, so two sides adding
 *   different names to one line change one declaration differently (a conflict, never a per-line
 *   union);
 * - a module-level `__all__` assigned a list or tuple of plain strings is a set-valued declaration:
 *   each string, with its trailing comma, is a member keyed by its text;
 * - a scope's docstring (its first statement, a string alone) is a declaration named `__doc__`;
 * - a comment at the declaration's indentation directly above it, and a comment on its last line,
 *   belong to it.
 */
export class PythonDeclarationService {
  /**
   * Lists a scope's declarations and, recursively, the members of its classes and of `__all__`.
   *
   * @param statements - the scope's statements: the module's named children, or a class body's.
   * @param isModule - whether the scope is the module, where `__all__` is read as a set.
   * @returns the declarations, containers before their members.
   */
  listScope(statements: readonly Node[], isModule: boolean): IMergeDeclaration[] {
    const declarations: IMergeDeclaration[] = [];
    const docstringPlace = statements.find((statement) => statement.type !== 'comment');
    let floor = 0;
    let index = 0;
    while (index < statements.length) {
      const statement = statements[index];
      const found = this.describeAt(statement, docstringPlace, isModule);
      if (found === null) {
        index += 1;
        continue;
      }
      const last = this.findTrailingComment(statements, this.findLast(statements, index, found));
      declarations.push(
        this.spanStatements(statements, this.findFirst(statements, index, floor), last, found),
        ...this.listMembers(statement, found),
      );
      index = last + 1;
      floor = index;
    }
    return declarations;
  }

  /**
   * Names a statement of a scope as a declaration: the scope's docstring, or what
   * {@link PythonDeclarationService.describe} makes of it.
   *
   * @param statement - the statement, if any.
   * @param docstringPlace - the scope's first statement that is not a comment.
   * @param isModule - whether the scope is the module.
   * @returns the declaration over the statement's own span; `null` for any other statement.
   */
  private describeAt(
    statement: Node | undefined,
    docstringPlace: Node | undefined,
    isModule: boolean,
  ): IMergeDeclaration | null {
    if (statement === docstringPlace && this.isString(statement)) {
      return this.declare(statement, 'docstring', docstringName, `docstring ${docstringName}`);
    }
    return this.describe(statement, isModule);
  }

  /**
   * Widens a declaration to the statements it owns: the comments above it, the rest of its run and
   * its trailing comment or attribute docstring.
   *
   * @param statements - the scope's statements.
   * @param first - the index of its first statement.
   * @param last - the index of its last statement.
   * @param found - the declaration over its own statement.
   * @returns the declaration spanning from the first statement to the last.
   */
  private spanStatements(
    statements: readonly Node[],
    first: number,
    last: number,
    found: IMergeDeclaration,
  ): IMergeDeclaration {
    return {
      ...found,
      start: statements[first]?.startIndex ?? found.start,
      end: statements[last]?.endIndex ?? found.end,
    };
  }

  /**
   * Names a statement as a declaration.
   *
   * @param statement - the statement.
   * @param isModule - whether it is a module-level statement.
   * @returns the declaration over the statement's own span; `null` for any other statement.
   */
  private describe(statement: Node | undefined, isModule: boolean): IMergeDeclaration | null {
    if (statement === undefined) {
      return null;
    }
    if (importNodeTypes.has(statement.type)) {
      return this.describeImport(statement);
    }
    const definition = this.readDefinition(statement);
    const kind = definitionKinds.get(definition.type);
    const definitionName = definition.childForFieldName('name')?.text;
    if (kind !== undefined && definitionName !== undefined) {
      return this.declare(statement, kind, definitionName, `${kind} ${definitionName}`);
    }
    return this.describeVariable(statement, isModule);
  }

  /**
   * Names an import statement: `from m import …` (and `from __future__ import …`) keyed by `m`
   * alone, a plain `import …` by its text with whitespace folded.
   *
   * @param statement - the import statement.
   * @returns the import declaration.
   */
  private describeImport(statement: Node): IMergeDeclaration {
    const module =
      statement.type === 'future_import_statement'
        ? '__future__'
        : statement.childForFieldName('module_name')?.text;
    const name = module ?? statement.text.replace(/\s+/gu, ' ');
    const key = module === undefined ? name : `from ${module}`;
    return this.declare(statement, pythonImportKind, name, key);
  }

  /**
   * Names an assignment to a plain name as a variable, or a module's `__all__` as its exports.
   *
   * @param statement - the statement.
   * @param isModule - whether it is a module-level statement.
   * @returns the declaration; `null` for any other statement.
   */
  private describeVariable(statement: Node, isModule: boolean): IMergeDeclaration | null {
    const name = this.readAssignment(statement)?.childForFieldName('left');
    if (statement.namedChildCount !== 1 || name?.type !== 'identifier') {
      return null;
    }
    const kind =
      isModule && name.text === exportsName && this.readExportStrings(statement) !== null
        ? 'exports'
        : 'variable';
    return this.declare(statement, kind, name.text, `${kind} ${name.text}`);
  }

  /**
   * Finds the statement a declaration ends at: the last of a run of same-named functions, or a
   * variable's attribute docstring.
   *
   * @param statements - the scope's statements.
   * @param index - the declaration's own statement.
   * @param found - the declaration.
   * @returns the index of its last statement.
   */
  private findLast(statements: readonly Node[], index: number, found: IMergeDeclaration): number {
    let last = index;
    const isFunction = found.kind === 'function';
    while (isFunction && this.isSameFunction(statements[last + 1], found)) {
      last += 1;
    }
    return found.kind === 'variable' && this.isAttributeDocstring(statements, last)
      ? last + 1
      : last;
  }

  /**
   * Tells whether the statement after a variable is its attribute docstring: a string alone on the
   * very next line.
   *
   * @param statements - the scope's statements.
   * @param last - the variable's statement.
   * @returns whether the next statement is its docstring.
   */
  private isAttributeDocstring(statements: readonly Node[], last: number): boolean {
    const next = statements[last + 1];
    const variableEndRow = statements[last]?.endPosition.row ?? -1;
    return this.isString(next) && next.startPosition.row === variableEndRow + 1;
  }

  /**
   * Walks back from a declaration over the comments that belong to it: each at its indentation, on
   * the line directly above the next, and after anything an earlier declaration took.
   *
   * @param statements - the scope's statements.
   * @param index - the declaration's own statement.
   * @param floor - the first statement no earlier declaration took.
   * @returns the index of the declaration's first statement.
   */
  private findFirst(statements: readonly Node[], index: number, floor: number): number {
    let first = index;
    const column = statements[index]?.startPosition.column;
    let comment = statements[first - 1];
    while (
      first > floor &&
      comment?.type === 'comment' &&
      comment.startPosition.column === column &&
      comment.endPosition.row + 1 === statements[first]?.startPosition.row
    ) {
      first -= 1;
      comment = statements[first - 1];
    }
    return first;
  }

  /**
   * Finds a comment on a declaration's last line, which belongs to it.
   *
   * @param statements - the scope's statements.
   * @param last - the declaration's last statement.
   * @returns the comment's index, or the last statement's when there is none.
   */
  private findTrailingComment(statements: readonly Node[], last: number): number {
    const next = statements[last + 1];
    const isTrailing =
      next?.type === 'comment' && next.startPosition.row === statements[last]?.endPosition.row;
    return isTrailing ? last + 1 : last;
  }

  /**
   * Lists the members of a class (its body's declarations) or of `__all__` (its strings).
   *
   * @param statement - the declaration's own statement.
   * @param found - the declaration.
   * @returns the members; empty for any other declaration.
   */
  private listMembers(statement: Node | undefined, found: IMergeDeclaration): IMergeDeclaration[] {
    if (statement === undefined) {
      return [];
    }
    if (found.kind === 'class') {
      const body = this.readDefinition(statement).childForFieldName('body');
      return this.listScope(body?.namedChildren ?? [], false);
    }
    return found.kind === 'exports'
      ? (this.readExportStrings(statement) ?? []).map((element) => this.declareExport(element))
      : [];
  }

  /**
   * Reads the strings `__all__` is assigned, when it is a list or tuple of nothing but plain
   * strings (comments aside). A concatenated string, a name or a call makes it a plain variable.
   *
   * @param statement - the assignment's statement.
   * @returns the strings, in order; or `null` when the value is anything else.
   */
  private readExportStrings(statement: Node): Node[] | null {
    const value = this.readAssignment(statement)?.childForFieldName('right');
    if (value === null || value === undefined || !exportsListTypes.has(value.type)) {
      return null;
    }
    const elements = value.namedChildren.filter((child) => child.type !== 'comment');
    return elements.every((element) => element.type === 'string') ? elements : null;
  }

  /**
   * Tells whether a statement is a function with the declaration's name, so it joins the run.
   *
   * @param statement - the next statement, if any.
   * @param found - the function declaration.
   * @returns whether it is a same-named function.
   */
  private isSameFunction(statement: Node | undefined, found: IMergeDeclaration): boolean {
    if (statement === undefined) {
      return false;
    }
    const definition = this.readDefinition(statement);
    return (
      definition.type === 'function_definition' &&
      definition.childForFieldName('name')?.text === found.name
    );
  }

  /**
   * Tells a statement that is a string alone: a docstring where it stands first in a scope or right
   * after a variable.
   *
   * @param statement - the statement, if any.
   * @returns whether it is an expression statement holding only a string.
   */
  private isString(statement: Node | undefined): statement is Node {
    return (
      statement?.type === 'expression_statement' &&
      statement.namedChildCount === 1 &&
      statement.firstNamedChild?.type === 'string'
    );
  }

  /**
   * Reads the definition a statement holds, under its decorators.
   *
   * @param statement - the statement.
   * @returns the decorated definition, or the statement itself.
   */
  private readDefinition(statement: Node): Node {
    return statement.type === 'decorated_definition'
      ? (statement.childForFieldName('definition') ?? statement)
      : statement;
  }

  /**
   * Reads the assignment an expression statement holds.
   *
   * @param statement - the statement.
   * @returns the assignment, or `null` when it holds none.
   */
  private readAssignment(statement: Node): Node | null {
    const assignment = statement.type === 'expression_statement' ? statement.firstNamedChild : null;
    return assignment?.type === 'assignment' ? assignment : null;
  }

  /**
   * Builds a member of `__all__`: one string and the comma after it, keyed by the string's text.
   * The comma is inside the span, so the text between members is whitespace (and comments). A last
   * string with no comma can still be spliced next to another; the result then re-parses with a
   * concatenated string, `__all__` is no longer a set, and the safety rule refuses it.
   *
   * @param element - the string.
   * @returns the member.
   */
  private declareExport(element: Node): IMergeDeclaration {
    const comma = element.nextSibling;
    const end = comma?.type === ',' ? comma.endIndex : element.endIndex;
    return {
      key: `export ${element.text}`,
      kind: 'export',
      name: element.text,
      start: element.startIndex,
      end,
    };
  }

  /**
   * Builds a declaration over a statement's own span.
   *
   * @param statement - the statement.
   * @param kind - the declaration's kind.
   * @param name - its name.
   * @param key - its key.
   * @returns the declaration.
   */
  private declare(statement: Node, kind: string, name: string, key: string): IMergeDeclaration {
    return { key, kind, name, start: statement.startIndex, end: statement.endIndex };
  }
}
