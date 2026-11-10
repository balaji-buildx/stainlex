import ts from 'typescript';

import type { IWalkedExport } from './interfaces/i-walked-export.js';
import { compareOrdinal, writeLastName } from './surface-type-text.ts';

/**
 * Orders symbols by name, ordinally.
 *
 * @param symbols - the symbols.
 * @returns a sorted copy.
 */
export function sortByName(symbols: readonly ts.Symbol[]): ts.Symbol[] {
  return [...symbols].sort((left, right) => compareOrdinal(left.name, right.name));
}

/**
 * Follows a re-export or import alias to the declaration it names.
 *
 * @param checker - the program's type checker.
 * @param symbol - an exported symbol.
 * @returns the declaration's symbol.
 */
export function resolveAlias(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
  return (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol);
}

/**
 * Follows a type alias that only renames another type declaration (`export type Message =
 * API.Message`) to that declaration, so it reads the same as a re-export of it (`export { type Message
 * }`): the two forms are one surface. An alias with type parameters or type arguments, or one that
 * names a class or any other value, is kept as written, since following it would hide a difference.
 *
 * @param checker - the program's type checker.
 * @param symbol - a resolved export symbol.
 * @param followed - the aliases followed so far, which end a (malformed) cycle.
 * @returns the renamed declaration's symbol, or `symbol` itself.
 */
function resolveRenamingAlias(
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
  followed: ReadonlySet<ts.Symbol> = new Set(),
): ts.Symbol {
  const target = readRenamedSymbol(checker, symbol);
  return target !== undefined && isTypeDeclaration(target) && !followed.has(target)
    ? resolveRenamingAlias(checker, target, new Set([...followed, symbol]))
    : symbol;
}

/**
 * Reads what a type alias renames, when it is written as a bare reference: no type parameters and
 * no type arguments.
 *
 * @param checker - the program's type checker.
 * @param symbol - a resolved symbol.
 * @returns the referenced declaration's symbol, or `undefined` for any other symbol.
 */
function readRenamedSymbol(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol | undefined {
  const declaration = symbol.declarations?.find(ts.isTypeAliasDeclaration);
  const isBareReference =
    declaration !== undefined &&
    declaration.typeParameters === undefined &&
    ts.isTypeReferenceNode(declaration.type) &&
    declaration.type.typeArguments === undefined;
  const renamed = isBareReference
    ? checker.getSymbolAtLocation(declaration.type.typeName)
    : undefined;
  return renamed === undefined ? undefined : resolveAlias(checker, renamed);
}

/**
 * Says whether a symbol is a type declaration only: an interface or type alias with no value side.
 *
 * @param symbol - a resolved symbol.
 * @returns `true` for a type-only declaration.
 */
function isTypeDeclaration(symbol: ts.Symbol): boolean {
  return (
    (symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) !== 0 &&
    (symbol.flags & ts.SymbolFlags.Value) === 0
  );
}

/**
 * Resolves a symbol to the declaration that is its surface: through every alias, then through
 * every type alias that only renames.
 *
 * @param checker - the program's type checker.
 * @param symbol - an exported or referenced symbol.
 * @returns the declaration's symbol.
 */
export function resolveSurfaceSymbol(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
  return resolveRenamingAlias(checker, resolveAlias(checker, symbol));
}

/**
 * Reads the name a declaration is declared under. A default-exported declaration's symbol is named
 * `default`, so its declaration's own name is read; a module re-exported as a namespace (`export *
 * as Pages from`) has a quoted file path for a name, so the export's name is used.
 *
 * @param target - the resolved declaration symbol.
 * @param exportName - the name it is exported under.
 * @returns the declared name.
 */
function readDeclaredName(target: ts.Symbol, exportName: string): string {
  const declaration = target.declarations?.[0];
  if (declaration === undefined || ts.isSourceFile(declaration)) {
    return exportName;
  }
  const name = ts.getNameOfDeclaration(declaration);
  return target.name === 'default' && name !== undefined ? name.getText() : target.name;
}

/**
 * Says whether an export gives a type only (see {@link IWalkedExport.isTypeOnly}).
 *
 * @param checker - the program's type checker.
 * @param symbol - the exported symbol, before alias resolution.
 * @param target - its resolved declaration.
 * @returns `true` for a type-only export.
 */
function isTypeOnlyExport(checker: ts.TypeChecker, symbol: ts.Symbol, target: ts.Symbol): boolean {
  if ((target.flags & ts.SymbolFlags.Value) === 0) {
    return true;
  }
  const seen = new Set<ts.Symbol>();
  let current: ts.Symbol | undefined = symbol;
  while (
    current !== undefined &&
    (current.flags & ts.SymbolFlags.Alias) !== 0 &&
    !seen.has(current)
  ) {
    if ((current.declarations ?? []).some(ts.isTypeOnlyImportOrExportDeclaration)) {
      return true;
    }
    seen.add(current);
    current = checker.getImmediateAliasedSymbol(current);
  }
  return false;
}

/**
 * Lists a namespace's exports. A class merged with a namespace carries its static members among the
 * same exports, so only a symbol declared directly in a namespace body counts; a module re-exported
 * as a namespace gives all its exports.
 *
 * @param checker - the program's type checker.
 * @param namespace - the namespace's symbol.
 * @returns the namespace's own exports.
 */
function listNamespaceExports(checker: ts.TypeChecker, namespace: ts.Symbol): ts.Symbol[] {
  const exports = checker.getExportsOfModule(namespace);
  if ((namespace.declarations ?? []).some(ts.isSourceFile)) {
    return exports;
  }
  return exports.filter((member) =>
    (member.declarations ?? []).some((declaration) => {
      const owner = ts.findAncestor(
        declaration.parent,
        (node) => ts.isModuleBlock(node) || ts.isClassLike(node),
      );
      return owner !== undefined && ts.isModuleBlock(owner);
    }),
  );
}

/**
 * Walks the public names of an SDK, depth first in sorted order, from its entry module.
 *
 * @remarks
 * A namespace reached by a second path (an alias, `default`) is listed there, pointing at the path
 * that lists its members, but not entered again, which also ends a cycle.
 */
export class ExportWalker {
  /** The exports found so far. */
  private readonly walked: IWalkedExport[] = [];

  /** Each namespace already entered, with the path its members are listed under. */
  private readonly entered = new Map<ts.Symbol, string>();

  /**
   * @param checker - the program's type checker.
   */
  constructor(private readonly checker: ts.TypeChecker) {}

  /**
   * Walks every public name below the entry module.
   *
   * @param rootExports - the entry module's exports.
   * @returns the exports, in walk order.
   */
  walkFrom(rootExports: readonly ts.Symbol[]): IWalkedExport[] {
    this.walk(rootExports, '');
    return this.walked;
  }

  /**
   * Records each of the given exports under a prefix, entering exported namespaces.
   *
   * @param symbols - the exports of one module or namespace.
   * @param prefix - the path of that module (empty) or namespace.
   */
  private walk(symbols: readonly ts.Symbol[], prefix: string): void {
    for (const symbol of sortByName(symbols)) {
      const target = resolveSurfaceSymbol(this.checker, symbol);
      const path = prefix === '' ? symbol.name : `${prefix}.${symbol.name}`;
      const isNamespace = (target.flags & ts.SymbolFlags.Module) !== 0;
      const listedAt = this.entered.get(target);
      this.walked.push({
        path,
        target,
        declaredName: readDeclaredName(target, symbol.name),
        membersListedAt: isNamespace ? (listedAt ?? path) : null,
        isTypeOnly: isTypeOnlyExport(this.checker, symbol, target),
      });
      if (isNamespace && listedAt === undefined) {
        this.entered.set(target, path);
        this.walk(listNamespaceExports(this.checker, target), path);
      }
    }
  }
}

/**
 * Builds the function that names a type reference in type text. A reference resolves to the
 * declaration it names; that declaration reads as its declared name when no other exported
 * declaration shares the name, and as its first export path otherwise, so `Beta.Messages`'s and
 * `Messages`'s same-named params types never read alike. A reference to nothing exported reads as
 * its last name.
 *
 * @param checker - the program's type checker.
 * @param walked - every export of the SDK.
 * @returns the naming function, for a {@link TypeTextWriter}.
 */
export function createReferenceNamer(
  checker: ts.TypeChecker,
  walked: readonly IWalkedExport[],
): (name: ts.EntityName | ts.Expression) => string {
  const firstPaths = new Map<ts.Symbol, IWalkedExport>();
  for (const entry of [...walked].sort((left, right) => compareOrdinal(left.path, right.path))) {
    if (!firstPaths.has(entry.target)) {
      firstPaths.set(entry.target, entry);
    }
  }
  const sharedNameCounts = new Map<string, number>();
  for (const entry of firstPaths.values()) {
    sharedNameCounts.set(entry.declaredName, (sharedNameCounts.get(entry.declaredName) ?? 0) + 1);
  }
  return (name) => {
    const symbol = checker.getSymbolAtLocation(name);
    const entry =
      symbol === undefined ? undefined : firstPaths.get(resolveSurfaceSymbol(checker, symbol));
    if (entry === undefined) {
      return writeLastName(name);
    }
    return (sharedNameCounts.get(entry.declaredName) ?? 0) > 1 ? entry.path : entry.declaredName;
  };
}
