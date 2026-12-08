import { existsSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

import ts from 'typescript';

import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import type { ISdkSurface } from '../interfaces/i-sdk-surface.js';
import type { ISurfaceDeclaration } from '../interfaces/i-surface-declaration.js';
import type { ISurfaceExport } from '../interfaces/i-surface-export.js';
import type { ISurfaceResourceMethod } from '../interfaces/i-surface-resource-method.js';
import type { IWalkedExport } from '../interfaces/i-walked-export.js';
import { DeclarationDescriber, isProtectedMember, isVisibleMember } from './surface-declaration.js';
import {
  createReferenceNamer,
  ExportWalker,
  resolveAlias,
  sortByName,
} from './surface-export-walker.js';
import { compareOrdinal, TypeTextWriter } from './surface-type-text.js';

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
 * Gives a module file's path relative to the SDK's entry directory, with `/` separators and without
 * its extension, so `client.d.ts` and `client.ts` both read `client`.
 *
 * @param root - the entry's directory.
 * @param fileName - the module file's path.
 * @returns the module path.
 */
function toModulePath(root: string, fileName: string): string {
  return relative(root, fileName).split(sep).join('/').replace(moduleExtensionPattern, '');
}

/**
 * Lists the resource methods below a class (see {@link ISurfaceResourceMethod}).
 *
 * @param describer - describes the methods' signatures, with its program's type checker.
 * @param owner - the client class, or a resource class reached from it.
 * @param prefix - the property path to `owner`; empty for the client, whose own methods are not
 *   resource methods.
 * @param ancestors - the classes on the current path, which end a cycle.
 * @returns the methods, in sorted path order.
 */
function listResourceMethods(
  describer: DeclarationDescriber,
  owner: ts.Symbol,
  prefix: string,
  ancestors: ReadonlySet<ts.Symbol>,
): ISurfaceResourceMethod[] {
  const { checker } = describer;
  const properties = checker
    .getDeclaredTypeOfSymbol(owner)
    .getProperties()
    .filter((property) => isVisibleMember(property) && !isProtectedMember(property));
  return sortByName(properties).flatMap((property) => {
    const path = prefix === '' ? property.name : `${prefix}.${property.name}`;
    const propertyType = checker.getTypeOfSymbol(property);
    if ((property.flags & ts.SymbolFlags.Method) !== 0) {
      return prefix === ''
        ? []
        : [{ path, signatures: describer.describeSignatures(propertyType) }];
    }
    const resource = propertyType.getSymbol();
    const isResource =
      resource !== undefined &&
      (resource.flags & ts.SymbolFlags.Class) !== 0 &&
      !ancestors.has(resource);
    return isResource
      ? listResourceMethods(describer, resource, path, new Set([...ancestors, resource]))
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
        [file.fileName],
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
  describer: DeclarationDescriber,
  rootExports: readonly ts.Symbol[],
): ISurfaceResourceMethod[] {
  const defaultExport = rootExports.find((symbol) => symbol.name === 'default');
  const client = defaultExport === undefined ? undefined : resolveAlias(checker, defaultExport);
  return client === undefined || (client.flags & ts.SymbolFlags.Class) === 0
    ? []
    : listResourceMethods(describer, client, '', new Set([client]));
}

/**
 * Describes every walked export, each declaration once however many paths reach it.
 *
 * @param describer - describes declarations.
 * @param walked - the walked exports.
 * @param root - the entry's directory, which module paths are relative to.
 * @returns the surface exports, sorted by path.
 */
function describeExports(
  describer: DeclarationDescriber,
  walked: readonly IWalkedExport[],
  root: string,
): ISurfaceExport[] {
  const described = new Map<ts.Symbol, ISurfaceDeclaration>();
  return walked
    .map(({ path, target, declaredName, membersListedAt, isTypeOnly }) => {
      let declaration = described.get(target);
      if (declaration === undefined) {
        const file = target.declarations?.[0]?.getSourceFile().fileName;
        declaration = describer.describeDeclaration(
          target,
          declaredName,
          file === undefined ? null : toModulePath(root, file),
        );
        described.set(target, declaration);
      }
      return { path, membersListedAt, isTypeOnly, ...declaration };
    })
    .sort((left, right) => compareOrdinal(left.path, right.path));
}

/**
 * Checks that the model holds nothing that differs between machines or runs (task 220, review
 * focus 1): an `import("…")` type, an absolute path, or a compiler-internal symbol name
 * (`__@asyncIterator@2872`), whose id differs per program.
 *
 * @param surface - the extracted model.
 * @param root - the entry's directory.
 * @throws SurfaceExtractionException when the model holds any of them.
 */
function assertPortable(surface: ISdkSurface, root: string): void {
  const text = JSON.stringify(surface);
  // JSON escapes a backslash, so a Windows path is searched for in its escaped form.
  const leaks = [
    'import(',
    '__@',
    JSON.stringify(root).slice(1, -1),
    root.replaceAll('\\', '/'),
  ].filter((leak) => text.includes(leak));
  if (leaks.length > 0) {
    throw new SurfaceExtractionException(
      `The surface model of ${root} holds ${leaks.join(', ')}, so it is not portable.`,
      [root],
    );
  }
}

/**
 * Reads the module symbol of the SDK's entry file.
 *
 * @param program - the program built from the entry.
 * @param checker - the program's type checker.
 * @param entryFile - the entry's absolute path.
 * @returns the entry module's symbol.
 * @throws SurfaceExtractionException when the entry is not a module (it has no import or export).
 */
function requireEntryModule(
  program: ts.Program,
  checker: ts.TypeChecker,
  entryFile: string,
): ts.Symbol {
  const entry = program.getSourceFile(entryFile);
  const entryModule = entry === undefined ? undefined : checker.getSymbolAtLocation(entry);
  if (entryModule === undefined) {
    throw new SurfaceExtractionException(`The SDK entry ${entryFile} is not a module.`, [
      entryFile,
    ]);
  }
  return entryModule;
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
    throw new SurfaceExtractionException(`The SDK entry ${entryFile} does not exist.`, [entryFile]);
  }
  const program = ts.createProgram([entryFile], compilerOptions);
  const checker = program.getTypeChecker();
  const root = dirname(entryFile);
  const sdkFiles = listSdkFiles(program, root);
  assertRelativeImportsResolve(checker, sdkFiles);
  const entryModule = requireEntryModule(program, checker, entryFile);
  const rootExports = checker.getExportsOfModule(entryModule);
  const walked = new ExportWalker(checker).walkFrom(rootExports);
  const describer = new DeclarationDescriber(
    checker,
    new TypeTextWriter(createReferenceNamer(checker, walked)),
  );
  const surface: ISdkSurface = {
    exports: describeExports(describer, walked, root),
    resourceMethods: listClientResourceMethods(checker, describer, rootExports),
    files: sdkFiles.map((file) => toModulePath(root, file.fileName)).sort(compareOrdinal),
  };
  assertPortable(surface, root);
  return surface;
}
