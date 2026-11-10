import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { ParameterPassing } from '../enums/parameter-passing.enum.js';
import { SurfaceDeclarationKind } from '../enums/surface-declaration-kind.enum.js';
import { SurfaceMemberKind } from '../enums/surface-member-kind.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import type { IPublicSurface } from '../interfaces/i-public-surface.js';
import type { ISdkSurface } from '../interfaces/i-sdk-surface.js';
import type { ISurfaceExport } from '../interfaces/i-surface-export.js';
import type { ISurfaceMember } from '../interfaces/i-surface-member.js';
import type { ISurfaceParameter } from '../interfaces/i-surface-parameter.js';
import type { ISurfaceSignature } from '../interfaces/i-surface-signature.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import type { ISurfaceType } from '../interfaces/i-surface-type.js';
import type { ISurfaceReader } from '../ports/surface-reader.port.js';
import { extractSurface } from './surface-extractor.js';
import { compareOrdinal } from './surface-type-text.js';

/**
 * Where an SDK's entry module is looked for, relative to its directory, in order: a generated SDK's
 * source entry, a source entry at the root, and a published package's declarations.
 */
const entryCandidates = ['src/index.ts', 'index.ts', 'index.d.ts'];

/**
 * The neutral kind of a declaration, in the order a merged declaration picks its one kind: a class or
 * function merged with a namespace (as a Stainless resource ships) is that class or function, so
 * `namespace` comes last.
 */
const declarationKinds: ReadonlyArray<readonly [SurfaceDeclarationKind, SurfaceSymbolKind]> = [
  [SurfaceDeclarationKind.class, SurfaceSymbolKind.class],
  [SurfaceDeclarationKind.enum, SurfaceSymbolKind.enum],
  [SurfaceDeclarationKind.function, SurfaceSymbolKind.function],
  [SurfaceDeclarationKind.interface, SurfaceSymbolKind.interface],
  [SurfaceDeclarationKind.typeAlias, SurfaceSymbolKind.typeAlias],
  [SurfaceDeclarationKind.variable, SurfaceSymbolKind.variable],
  [SurfaceDeclarationKind.namespace, SurfaceSymbolKind.namespace],
];

/**
 * Renders a type with its top-level `null` and `undefined` written back, for a type inside a
 * signature's text.
 *
 * @param type - the type.
 * @returns for example `Item | null`.
 */
function renderType(type: ISurfaceType): string {
  const nullPart = type.isNullable ? ' | null' : '';
  return `${type.text}${nullPart}${type.isUndefinable ? ' | undefined' : ''}`;
}

/**
 * Writes a callable's signatures as one type text: each overload `(A, B?, ...C) => R`, in declaration
 * order, joined by ` & `. Parameter names are left out, because TypeScript passes by position.
 *
 * @param signatures - the overloads.
 * @returns the text.
 */
function writeSignatures(signatures: readonly ISurfaceSignature[]): string {
  return signatures
    .map((signature) => {
      const parameters = signature.parameters.map((parameter) => {
        const rest = parameter.isRest ? '...' : '';
        return `${rest}${renderType(parameter.type)}${parameter.isOptional ? '?' : ''}`;
      });
      return `(${parameters.join(', ')}) => ${renderType(signature.returnType)}`;
    })
    .join(' & ');
}

/**
 * Lists a callable's parameters across its overloads, by position. A position takes its name and
 * passing from the first overload that has it, and is optional when any overload leaves it out or
 * declares it optional, because a caller may then omit it.
 *
 * @param signatures - the overloads.
 * @returns the parameters.
 */
function mergeParameters(signatures: readonly ISurfaceSignature[]): ISurfaceParameter[] {
  const width = Math.max(0, ...signatures.map((signature) => signature.parameters.length));
  return Array.from({ length: width }, (_, index): ISurfaceParameter => {
    const declared = signatures.flatMap((signature) => signature.parameters[index] ?? []);
    const [first] = declared;
    return {
      name: first?.name ?? '',
      passing: first?.isRest === true ? ParameterPassing.rest : ParameterPassing.positional,
      isOptional:
        declared.length < signatures.length || declared.some((parameter) => parameter.isOptional),
    };
  });
}

/**
 * Builds a callable symbol: a function, a method, a constructor or a call signature.
 *
 * @param path - the symbol's path.
 * @param kind - its kind.
 * @param signatures - its overloads.
 * @returns the symbol; its type text is the signatures' text, so it carries nullability itself.
 */
function toCallableSymbol(
  path: string,
  kind: SurfaceSymbolKind,
  signatures: readonly ISurfaceSignature[],
): ISurfaceSymbol {
  const parameters = mergeParameters(signatures);
  const typeText = writeSignatures(signatures);
  return { path, kind, typeText, isOptional: false, isNullable: false, parameters };
}

/**
 * Builds a symbol that holds a value of one type: a property, an index signature, a variable or a
 * type alias.
 *
 * @param path - the symbol's path.
 * @param kind - its kind.
 * @param type - its type, if it has one.
 * @param isOptional - whether a caller may leave it out.
 * @returns the symbol; `null` and `undefined` both make it nullable.
 */
function toValueSymbol(
  path: string,
  kind: SurfaceSymbolKind,
  type: ISurfaceType | null,
  isOptional: boolean,
): ISurfaceSymbol {
  const isNullable = type !== null && (type.isNullable || type.isUndefinable);
  return { path, kind, typeText: type?.text ?? '', isOptional, isNullable, parameters: [] };
}

/**
 * Maps one member of an export to a symbol. An instance member is joined to its owner by `#`; a
 * static member and the constructor, which a caller reaches through the class, by `.`. An index
 * signature is a `property` named by its key type (`Headers#[string]`); a call signature is a
 * `method` named `()` and a construct signature a `method` named `new()`.
 *
 * @param owner - the export's path.
 * @param member - the member.
 * @returns the symbol.
 */
function toMemberSymbol(owner: string, member: ISurfaceMember): ISurfaceSymbol {
  const isReachedThroughClass = member.isStatic || member.kind === SurfaceMemberKind.constructor;
  const path = `${owner}${isReachedThroughClass ? '.' : '#'}${member.name}`;
  const isValue =
    member.kind === SurfaceMemberKind.property || member.kind === SurfaceMemberKind.indexSignature;
  return isValue
    ? toValueSymbol(path, SurfaceSymbolKind.property, member.type, member.isOptional)
    : toCallableSymbol(path, SurfaceSymbolKind.method, member.signatures);
}

/**
 * Maps one export to its symbol: a function is callable, a class or interface reads as its bases, a
 * type alias or variable as its type.
 *
 * @param entry - the export.
 * @returns the symbol.
 */
function toExportSymbol(entry: ISurfaceExport): ISurfaceSymbol {
  const kind =
    declarationKinds.find(([declarationKind]) => entry.kinds.includes(declarationKind))?.[1] ??
    SurfaceSymbolKind.variable;
  if (kind === SurfaceSymbolKind.function) {
    return toCallableSymbol(entry.path, kind, entry.signatures);
  }
  const symbol = toValueSymbol(entry.path, kind, entry.type, false);
  return entry.type === null ? { ...symbol, typeText: entry.bases.join(', ') } : symbol;
}

/**
 * Lists the paths of every static class member (`Anthropic.NotFoundError`).
 *
 * @param surface - the extracted model.
 * @returns the paths.
 */
function listStaticPaths(surface: ISdkSurface): Set<string> {
  return new Set(
    surface.exports.flatMap((entry) =>
      entry.members
        .filter((member) => member.isStatic)
        .map((member) => `${entry.path}.${member.name}`),
    ),
  );
}

/**
 * Maps the TypeScript surface model to the neutral one. Resource methods are prefixed with the
 * default-exported client's declared name (`Client.messages.create`).
 *
 * @remarks
 * TypeScript keeps values and types apart, so one name can be both: a client class's static member
 * `Anthropic.NotFoundError` beside its namespace's type-only export of the same name. That path is
 * the static member, the value a caller writes; the type's members stay under its `#` paths.
 *
 * @param surface - the extracted model.
 * @returns the symbols, sorted by ordinal path.
 * @throws SurfaceExtractionException when two symbols share a path any other way.
 */
function toSymbols(surface: ISdkSurface): ISurfaceSymbol[] {
  const client = surface.exports.find((entry) => entry.path === 'default')?.declaredName;
  const staticPaths = listStaticPaths(surface);
  const symbols = [
    ...surface.exports.flatMap((entry) => [
      ...(entry.isTypeOnly && staticPaths.has(entry.path) ? [] : [toExportSymbol(entry)]),
      ...entry.members.map((member) => toMemberSymbol(entry.path, member)),
    ]),
    ...surface.resourceMethods.map((method) =>
      toCallableSymbol(
        `${client ?? ''}.${method.path}`,
        SurfaceSymbolKind.method,
        method.signatures,
      ),
    ),
  ].sort((left, right) => compareOrdinal(left.path, right.path));
  const repeated = symbols.find((symbol, index) => symbols[index - 1]?.path === symbol.path);
  if (repeated !== undefined) {
    throw new SurfaceExtractionException(`Two public symbols share the path ${repeated.path}.`);
  }
  return symbols;
}

/**
 * Finds an SDK's entry module (see {@link entryCandidates}).
 *
 * @param sdkDirectory - the SDK's root directory.
 * @returns the entry's path.
 * @throws SurfaceExtractionException when the directory holds none of the candidates.
 */
function requireEntryPath(sdkDirectory: string): string {
  const entryPath = entryCandidates
    .map((candidate) => join(sdkDirectory, candidate))
    .find((candidate) => existsSync(candidate));
  if (entryPath === undefined) {
    throw new SurfaceExtractionException(
      `${sdkDirectory} holds no SDK entry: none of ${entryCandidates.join(', ')}.`,
      [sdkDirectory],
    );
  }
  return entryPath;
}

/**
 * Reads a TypeScript SDK's public surface through the compiler API ({@link extractSurface}) and maps
 * it to the neutral model (design §3.1.2).
 *
 * @remarks
 * Every export is a symbol at its export path (`Client`, `Client.Items.Item`), and every member of a
 * class, interface or object type alias one below it (`Message#role`, `Client.constructor`). The
 * default-exported client's resource methods are methods at `Client.messages.create`. A merged
 * declaration takes one kind, namespace last. A callable's type text is its overloads' text, and its
 * parameters are `positional`, a rest parameter `rest`.
 */
export class TypeScriptSurfaceReader implements ISurfaceReader {
  readonly target = 'typescript';

  /**
   * Reads the public surface of the SDK in one directory.
   *
   * @param sdkDirectory - the absolute path of the SDK's root directory.
   * @returns the surface, its symbols sorted by ordinal path.
   * @throws SurfaceExtractionException (as a rejection) when the entry is missing or does not
   *   resolve, or two symbols share a path.
   */
  read(sdkDirectory: string): Promise<IPublicSurface> {
    return new Promise((resolve) => {
      const surface = extractSurface(requireEntryPath(sdkDirectory));
      resolve({ target: this.target, symbols: toSymbols(surface) });
    });
  }
}
