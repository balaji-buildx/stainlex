import { existsSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

import ts from 'typescript';

import { SurfaceExtractionException } from './exceptions/surface-extraction.exception.js';
import type { ISdkSurface } from './interfaces/i-sdk-surface.js';
import type { ISurfaceDeclaration } from './interfaces/i-surface-declaration.js';
import type { ISurfaceExport } from './interfaces/i-surface-export.js';
import type { ISurfaceResourceMethod } from './interfaces/i-surface-resource-method.js';
import {
  describeDeclaration,
  describeSignature,
  isProtectedMember,
  isVisibleMember,
} from './surface-declaration.ts';
import { compareOrdinal } from './surface-type-text.ts';

/**
 * The compiler options the extractor reads an SDK with. `Bundler` resolution maps a `./client.js`
 * specifier to `client.d.ts` and resolves an extensionless one, so a published package's declaration
 * files and a generated SDK's sources both resolve. The default library for the target includes the
 * DOM, whose `Headers` and `Response` an SDK's types name.
 */
const compilerOptions: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
};

/** A module file's extension: `.d.ts`, `.d.mts`, `.ts`, `.mts`, `.tsx` and their kin. */
const moduleExtensionPattern = /(\.d)?\.[cm]?tsx?$/;

/**
 * Orders symbols by name, ordinally.
 *
 * @param symbols - the symbols.
 * @returns a sorted copy.
 */
function sortByName(symbols: readonly ts.Symbol[]): ts.Symbol[] {
  return [...symbols].sort((left, right) => compareOrdinal(left.name, right.name));
}

/**
 * Follows a re-export or import alias to the declaration it names.
 *
 * @param checker - the program's type checker.
 * @param symbol - an exported symbol.
 * @returns the declaration's symbol.
 */
function resolveAlias(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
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
  const declaration = symbol.declarations?.find(ts.isTypeAliasDeclaration);
  const renamed =
    declaration?.typeParameters === undefined &&
    declaration !== undefined &&
    ts.isTypeReferenceNode(declaration.type) &&
    declaration.type.typeArguments === undefined
      ? checker.getSymbolAtLocation(declaration.type.typeName)
      : undefined;
  const target = renamed === undefined ? undefined : resolveAlias(checker, renamed);
  const isTypeOnly =
    target !== undefined &&
    (target.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) !== 0 &&
    (target.flags & ts.SymbolFlags.Value) === 0;
  return isTypeOnly && !followed.has(target)
    ? resolveRenamingAlias(checker, target, new Set([...followed, symbol]))
    : symbol;
}

/**
 * Lists a namespace's exports. A class merged with a namespace carries its static members among the
 * same exports, so only a symbol declared directly in a namespace body counts.
 *
 * @param checker - the program's type checker.
 * @param namespace - the namespace's symbol.
 * @returns the namespace's own exports.
 */
function listNamespaceExports(checker: ts.TypeChecker, namespace: ts.Symbol): ts.Symbol[] {
  return checker.getExportsOfModule(namespace).filter((member) =>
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
 * Walks the public names of an SDK, depth first in sorted order, from one module or namespace.
 *
 * @remarks
 * A namespace reached by a second path (an alias, `default`) is listed there, pointing at the path
 * that lists its members, but not entered again,
 * which also ends a cycle.
 */
class ExportWalker {
  /** The surface exports found so far. */
  readonly exports: ISurfaceExport[] = [];

  /** Each namespace already entered, with the path its members are listed under. */
  private readonly entered = new Map<ts.Symbol, string>();

  /** Each declaration described so far, since one declaration is reached by several paths. */
  private readonly described = new Map<ts.Symbol, ISurfaceDeclaration>();

  /**
   * @param checker - the program's type checker.
   */
  constructor(private readonly checker: ts.TypeChecker) {}

  /**
   * Records each of the given exports under a prefix, entering exported namespaces.
   *
   * @param symbols - the exports of one module or namespace.
   * @param prefix - the path of that module (empty) or namespace.
   */
  walk(symbols: readonly ts.Symbol[], prefix: string): void {
    for (const symbol of sortByName(symbols)) {
      const target = resolveRenamingAlias(this.checker, resolveAlias(this.checker, symbol));
      const path = prefix === '' ? symbol.name : `${prefix}.${symbol.name}`;
      let declaration = this.described.get(target);
      if (declaration === undefined) {
        declaration = describeDeclaration(this.checker, target);
        this.described.set(target, declaration);
      }
      const isNamespace = (target.flags & ts.SymbolFlags.Module) !== 0;
      const listedAt = this.entered.get(target);
      this.exports.push({
        path,
        membersListedAt: isNamespace ? (listedAt ?? path) : null,
        ...declaration,
      });
      if (isNamespace && listedAt === undefined) {
        this.entered.set(target, path);
        this.walk(listNamespaceExports(this.checker, target), path);
      }
    }
  }
}

/**
 * Lists the resource methods below a class (see {@link ISurfaceResourceMethod}).
 *
 * @param checker - the program's type checker.
 * @param owner - the client class, or a resource class reached from it.
 * @param prefix - the property path to `owner`; empty for the client, whose own methods are not
 *   resource methods.
 * @param ancestors - the classes on the current path, which end a cycle.
 * @returns the methods, in sorted path order.
 */
function listResourceMethods(
  checker: ts.TypeChecker,
  owner: ts.Symbol,
  prefix: string,
  ancestors: ReadonlySet<ts.Symbol>,
): ISurfaceResourceMethod[] {
  const properties = checker
    .getDeclaredTypeOfSymbol(owner)
    .getProperties()
    .filter((property) => isVisibleMember(property) && !isProtectedMember(property));
  return sortByName(properties).flatMap((property) => {
    const path = prefix === '' ? property.name : `${prefix}.${property.name}`;
    const propertyType = checker.getTypeOfSymbol(property);
    if ((property.flags & ts.SymbolFlags.Method) !== 0) {
      const signatures = propertyType
        .getCallSignatures()
        .map((signature) => describeSignature(checker, signature));
      return prefix === '' ? [] : [{ path, signatures }];
    }
    const resource = propertyType.getSymbol();
    const isResource =
      resource !== undefined &&
      (resource.flags & ts.SymbolFlags.Class) !== 0 &&
      !ancestors.has(resource);
    return isResource
      ? listResourceMethods(checker, resource, path, new Set([...ancestors, resource]))
      : [];
  });
}

/**
 * Lists the SDK's own source files: those under the entry's directory, outside `node_modules` and
 * the default library.
 *
 * @param program - the program.
 * @param root - the entry's directory.
 * @returns the files.
 */
function listSdkFiles(program: ts.Program, root: string): ts.SourceFile[] {
  return program.getSourceFiles().filter((file) => {
    const path = relative(root, file.fileName).replaceAll('\\', '/');
    return (
      !program.isSourceFileDefaultLibrary(file) &&
      !path.startsWith('../') &&
      !path.split('/').includes('node_modules')
    );
  });
}

/**
 * Reads a statement's module specifier when it is a relative one (`./client.js`).
 *
 * @param statement - a top-level statement.
 * @returns the specifier of a relative import or re-export, or `undefined`.
 */
function readRelativeSpecifier(statement: ts.Statement): ts.StringLiteral | undefined {
  const specifier =
    ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
      ? statement.moduleSpecifier
      : undefined;
  const isRelative =
    specifier !== undefined && ts.isStringLiteral(specifier) && specifier.text.startsWith('.');
  return isRelative ? specifier : undefined;
}

/**
 * Checks that every relative import and re-export of the SDK's own files resolves. An unresolved one
 * would turn its names into `any` and give a plausible but wrong model.
 *
 * @param checker - the program's type checker.
 * @param files - the SDK's own files.
 * @throws SurfaceExtractionException naming the first file and specifier that do not resolve.
 */
function assertRelativeImportsResolve(
  checker: ts.TypeChecker,
  files: readonly ts.SourceFile[],
): void {
  for (const file of files) {
    const unresolved = file.statements
      .map(readRelativeSpecifier)
      .find(
        (specifier) =>
          specifier !== undefined && checker.getSymbolAtLocation(specifier) === undefined,
      );
    if (unresolved !== undefined) {
      throw new SurfaceExtractionException(
        `${file.fileName} imports ${unresolved.getText()}, which does not resolve.`,
      );
    }
  }
}

/**
 * Lists the default-exported client's resource methods.
 *
 * @param checker - the program's type checker.
 * @param rootExports - the entry module's exports.
 * @returns the methods; none when the default export is missing or is not a class.
 */
function listClientResourceMethods(
  checker: ts.TypeChecker,
  rootExports: readonly ts.Symbol[],
): ISurfaceResourceMethod[] {
  const defaultExport = rootExports.find((symbol) => symbol.name === 'default');
  const client = defaultExport === undefined ? undefined : resolveAlias(checker, defaultExport);
  return client === undefined || (client.flags & ts.SymbolFlags.Class) === 0
    ? []
    : listResourceMethods(checker, client, '', new Set([client]));
}

/**
 * Extracts the normalised public surface of a TypeScript SDK from its entry module (design §3.1),
 * through the TypeScript compiler API.
 *
 * @remarks
 * The extractor is generic: it knows nothing about any one SDK. The entry may be a published
 * package's `index.d.ts` or a generated SDK's `src/index.ts`, and both give the same model for the same
 * surface. Type errors elsewhere in the program do not stop extraction; an unresolved relative import
 * of the SDK's own does.
 *
 * @param entryPath - the path of the SDK's entry module.
 * @returns the surface model.
 * @throws SurfaceExtractionException when the entry is missing or not a module, or an own relative
 *   import does not resolve.
 */
export function extractSurface(entryPath: string): ISdkSurface {
  const entryFile = resolve(entryPath);
  if (!existsSync(entryFile)) {
    throw new SurfaceExtractionException(`The SDK entry ${entryFile} does not exist.`);
  }
  const program = ts.createProgram([entryFile], compilerOptions);
  const checker = program.getTypeChecker();
  const root = dirname(entryFile);
  const sdkFiles = listSdkFiles(program, root);
  assertRelativeImportsResolve(checker, sdkFiles);
  const entry = program.getSourceFile(entryFile);
  const entryModule = entry === undefined ? undefined : checker.getSymbolAtLocation(entry);
  if (entryModule === undefined) {
    throw new SurfaceExtractionException(`The SDK entry ${entryFile} is not a module.`);
  }
  const rootExports = checker.getExportsOfModule(entryModule);
  const walker = new ExportWalker(checker);
  walker.walk(rootExports, '');
  return {
    exports: walker.exports.sort((left, right) => compareOrdinal(left.path, right.path)),
    resourceMethods: listClientResourceMethods(checker, rootExports),
    files: sdkFiles
      .map((file) =>
        relative(root, file.fileName).replaceAll('\\', '/').replace(moduleExtensionPattern, ''),
      )
      .sort(compareOrdinal),
  };
}
