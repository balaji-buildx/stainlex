import ts from 'typescript';

import { SurfaceMemberKind } from './enums/surface-member-kind.enum.js';
import { SurfaceSymbolKind } from './enums/surface-symbol-kind.enum.js';
import type { ISurfaceDeclaration } from './interfaces/i-surface-declaration.js';
import type { ISurfaceMember } from './interfaces/i-surface-member.js';
import type { ISurfaceParameter } from './interfaces/i-surface-parameter.js';
import type { ISurfaceSignature } from './interfaces/i-surface-signature.js';
import type { ISurfaceType } from './interfaces/i-surface-type.js';
import {
  compareOrdinal,
  describeTypeNode,
  describeTypeText,
  writeTypeText,
} from './surface-type-text.ts';

/** The symbol flag behind each surface kind, in the order a merged declaration lists its kinds. */
const kindFlags: ReadonlyArray<readonly [SurfaceSymbolKind, ts.SymbolFlags]> = [
  [SurfaceSymbolKind.class, ts.SymbolFlags.Class],
  [SurfaceSymbolKind.enum, ts.SymbolFlags.Enum],
  [SurfaceSymbolKind.function, ts.SymbolFlags.Function],
  [SurfaceSymbolKind.interface, ts.SymbolFlags.Interface],
  [SurfaceSymbolKind.namespace, ts.SymbolFlags.Module],
  [SurfaceSymbolKind.typeAlias, ts.SymbolFlags.TypeAlias],
  [SurfaceSymbolKind.variable, ts.SymbolFlags.Variable],
];

/**
 * Describes a type the compiler computed, for a declaration the source left unannotated.
 *
 * @param checker - the program's type checker.
 * @param type - the type.
 * @returns the surface type, through the same normaliser as a written type.
 */
function describeComputedType(checker: ts.TypeChecker, type: ts.Type): ISurfaceType {
  return describeTypeText(checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation));
}

/**
 * Says whether a member is private, by modifier or by a `#private` name, and so not surface.
 *
 * @param declaration - the member's declaration.
 * @returns `true` when it is private.
 */
function isPrivate(declaration: ts.Declaration): boolean {
  const name = ts.getNameOfDeclaration(declaration);
  const isHashPrivate = name !== undefined && ts.isPrivateIdentifier(name);
  return (
    isHashPrivate || (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Private) !== 0
  );
}

/**
 * Says whether a symbol is public or protected surface: it has a declaration, and none is private.
 *
 * @param symbol - a member symbol.
 * @returns `true` for a public or protected member.
 */
export function isVisibleMember(symbol: ts.Symbol): boolean {
  const declarations = symbol.declarations ?? [];
  return declarations.length > 0 && !declarations.some(isPrivate);
}

/**
 * Says whether a member is protected.
 *
 * @param symbol - a visible member symbol.
 * @returns `true` when a declaration carries `protected`.
 */
export function isProtectedMember(symbol: ts.Symbol): boolean {
  return (symbol.declarations ?? []).some(
    (declaration) => (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Protected) !== 0,
  );
}

/**
 * Describes one parameter of a signature.
 *
 * @param checker - the program's type checker.
 * @param parameter - the parameter's symbol.
 * @param index - its position, which names a destructured parameter (`arg0`).
 * @returns the surface parameter.
 */
function describeParameter(
  checker: ts.TypeChecker,
  parameter: ts.Symbol,
  index: number,
): ISurfaceParameter {
  const declaration = parameter.valueDeclaration;
  if (declaration === undefined || !ts.isParameter(declaration)) {
    const type = describeComputedType(checker, checker.getTypeOfSymbol(parameter));
    return { name: parameter.name, isOptional: false, isRest: false, type };
  }
  return {
    name: ts.isIdentifier(declaration.name) ? declaration.name.text : `arg${String(index)}`,
    isOptional: checker.isOptionalParameter(declaration),
    isRest: declaration.dotDotDotToken !== undefined,
    type:
      declaration.type === undefined
        ? describeComputedType(checker, checker.getTypeOfSymbol(parameter))
        : describeTypeNode(declaration.type),
  };
}

/**
 * Describes one call or construct signature.
 *
 * @param checker - the program's type checker.
 * @param signature - the signature.
 * @returns the surface signature; the return type is the written one, else the computed one (a
 *   constructor's instance type).
 */
export function describeSignature(
  checker: ts.TypeChecker,
  signature: ts.Signature,
): ISurfaceSignature {
  // A synthesised signature (an implicit constructor) has no declaration, or none that writes a type.
  const declaration = signature.declaration;
  const writtenReturn =
    declaration === undefined || ts.isJSDocSignature(declaration) ? undefined : declaration.type;
  return {
    parameters: signature
      .getParameters()
      .map((parameter, index) => describeParameter(checker, parameter, index)),
    returnType:
      writtenReturn === undefined
        ? describeComputedType(checker, signature.getReturnType())
        : describeTypeNode(writtenReturn),
  };
}

/**
 * Reads the type a property's declaration writes, if it writes one.
 *
 * @param declaration - a property, property signature or get accessor declaration.
 * @returns the written type node, or `undefined` for an unannotated or other declaration.
 */
function readWrittenType(declaration: ts.Declaration): ts.TypeNode | undefined {
  const isProperty =
    ts.isPropertyDeclaration(declaration) ||
    ts.isPropertySignature(declaration) ||
    ts.isGetAccessorDeclaration(declaration);
  return isProperty ? declaration.type : undefined;
}

/**
 * Reads a member's name. A member keyed by a well-known symbol is named as its source writes it
 * (`[Symbol.asyncIterator]`), because the compiler's own name for it (`__@asyncIterator@2872`)
 * carries a symbol id that differs between programs.
 *
 * @param member - the member's symbol.
 * @param declaration - its declaration, if it has one.
 * @returns the name.
 */
function readMemberName(member: ts.Symbol, declaration: ts.Declaration | undefined): string {
  const name = declaration === undefined ? undefined : ts.getNameOfDeclaration(declaration);
  return name !== undefined && ts.isComputedPropertyName(name)
    ? `[${name.expression.getText()}]`
    : member.name;
}

/**
 * Describes one visible member of a class, an interface or an object type alias.
 *
 * @param checker - the program's type checker.
 * @param member - the member's symbol.
 * @param isStatic - whether it is a static class member.
 * @returns the surface member.
 */
function describeMember(
  checker: ts.TypeChecker,
  member: ts.Symbol,
  isStatic: boolean,
): ISurfaceMember {
  const declaration = member.valueDeclaration ?? member.declarations?.[0];
  const memberType = checker.getTypeOfSymbol(member);
  const isMethod = (member.flags & ts.SymbolFlags.Method) !== 0;
  const writtenType = declaration === undefined ? undefined : readWrittenType(declaration);
  let type: ISurfaceType | null = null;
  if (!isMethod) {
    type =
      writtenType === undefined
        ? describeComputedType(checker, memberType)
        : describeTypeNode(writtenType);
  }
  return {
    name: readMemberName(member, declaration),
    kind: isMethod ? SurfaceMemberKind.method : SurfaceMemberKind.property,
    isStatic,
    isProtected: isProtectedMember(member),
    isOptional: (member.flags & ts.SymbolFlags.Optional) !== 0,
    type,
    signatures: isMethod
      ? memberType.getCallSignatures().map((signature) => describeSignature(checker, signature))
      : [],
  };
}

/**
 * Says whether a static-side property is a class member, rather than a namespace export merged into
 * the class (`Client.Items`) or the implicit `prototype`.
 *
 * @param symbol - a property of the class's static side.
 * @returns `true` for a declared static member.
 */
function isStaticClassMember(symbol: ts.Symbol): boolean {
  return (symbol.declarations ?? []).some((declaration) => ts.isClassLike(declaration.parent));
}

/**
 * Lists a declaration's members (see {@link ISurfaceDeclaration.members}).
 *
 * @param checker - the program's type checker.
 * @param symbol - the resolved declaration symbol.
 * @returns the members, sorted by name, instance before static.
 */
function listMembers(checker: ts.TypeChecker, symbol: ts.Symbol): ISurfaceMember[] {
  const aliasNode = symbol.declarations?.find(ts.isTypeAliasDeclaration)?.type;
  const isObjectAlias =
    aliasNode !== undefined &&
    (ts.isTypeLiteralNode(aliasNode) || ts.isIntersectionTypeNode(aliasNode));
  const hasInstanceMembers =
    (symbol.flags & (ts.SymbolFlags.Class | ts.SymbolFlags.Interface)) !== 0 || isObjectAlias;
  const instance = hasInstanceMembers
    ? checker.getDeclaredTypeOfSymbol(symbol).getProperties().filter(isVisibleMember)
    : [];
  const members = instance.map((member) => describeMember(checker, member, false));
  if ((symbol.flags & ts.SymbolFlags.Class) !== 0) {
    const staticSide = checker.getTypeOfSymbol(symbol);
    const statics = staticSide.getProperties().filter(isStaticClassMember);
    members.push(
      ...statics.filter(isVisibleMember).map((member) => describeMember(checker, member, true)),
      {
        name: 'constructor',
        kind: SurfaceMemberKind.constructor,
        isStatic: false,
        isProtected: false,
        isOptional: false,
        type: null,
        signatures: staticSide
          .getConstructSignatures()
          .map((signature) => describeSignature(checker, signature)),
      },
    );
  }
  return members.sort((left, right) =>
    compareOrdinal(left.name, right.name) !== 0
      ? compareOrdinal(left.name, right.name)
      : Number(left.isStatic) - Number(right.isStatic),
  );
}

/**
 * Describes the declaration a public export resolves to.
 *
 * @param checker - the program's type checker.
 * @param symbol - the resolved declaration symbol (never an alias).
 * @returns the surface declaration.
 */
export function describeDeclaration(
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
): ISurfaceDeclaration {
  const declarations = symbol.declarations ?? [];
  const aliasDeclaration = declarations.find(ts.isTypeAliasDeclaration);
  const variableDeclaration = declarations.find(ts.isVariableDeclaration);
  let type: ISurfaceType | null = null;
  if (aliasDeclaration !== undefined) {
    type = describeTypeNode(aliasDeclaration.type);
  } else if (variableDeclaration !== undefined) {
    type =
      variableDeclaration.type === undefined
        ? describeComputedType(checker, checker.getTypeOfSymbol(symbol))
        : describeTypeNode(variableDeclaration.type);
  }
  const isFunction = (symbol.flags & ts.SymbolFlags.Function) !== 0;
  return {
    declaredName: symbol.name,
    kinds: kindFlags.filter(([, flag]) => (symbol.flags & flag) !== 0).map(([kind]) => kind),
    bases: declarations
      .flatMap((declaration) =>
        ts.isClassLike(declaration) || ts.isInterfaceDeclaration(declaration)
          ? (declaration.heritageClauses ?? [])
          : [],
      )
      .flatMap((clause) => clause.types.map(writeTypeText)),
    type,
    members: listMembers(checker, symbol),
    signatures: isFunction
      ? checker
          .getTypeOfSymbol(symbol)
          .getCallSignatures()
          .map((signature) => describeSignature(checker, signature))
      : [],
  };
}
