import ts from 'typescript';

import { SurfaceExtractionException } from './exceptions/surface-extraction.exception.js';
import type { ISurfaceType } from './interfaces/i-surface-type.js';

/** A run of whitespace, collapsed to one space in text the normaliser does not rebuild. */
const whitespacePattern = /\s+/g;

/** The name a parsed type text is declared under before its type node is read. */
const parsedAliasName = 'SurfaceType';

/**
 * Orders two strings by UTF-16 code unit, the same on every OS and ICU locale (task 220, review
 * focus 1); `localeCompare` is not.
 *
 * @param left - one string.
 * @param right - the other.
 * @returns a negative number, zero or a positive number, as `Array.prototype.sort` expects.
 */
export function compareOrdinal(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}

/**
 * Gives the last part of a qualified name: `Shared.Model` gives `Model`.
 *
 * @param name - the name.
 * @returns its last identifier.
 */
function lastName(name: ts.EntityName | ts.Expression): string {
  return name.getText().split('.').pop()?.trim() ?? '';
}

/**
 * Lists the members of a union, looking through parentheses and nested unions.
 *
 * @param node - a type node.
 * @returns the union's members, or the node itself when it is no union.
 */
function flattenUnion(node: ts.TypeNode): ts.TypeNode[] {
  if (ts.isParenthesizedTypeNode(node)) {
    return flattenUnion(node.type);
  }
  return ts.isUnionTypeNode(node) ? node.types.flatMap(flattenUnion) : [node];
}

/**
 * Writes types joined by an operator, sorted and each once, parenthesising a member that would
 * otherwise bind differently (a union inside an intersection; a function, constructor or conditional
 * type beside another member).
 *
 * @param nodes - the member types.
 * @param separator - ` | ` or ` & `.
 * @returns the joined text.
 */
function writeSorted(nodes: readonly ts.TypeNode[], separator: string): string {
  const hasSiblings = nodes.length > 1;
  const texts = nodes.map((node) => {
    const inner = ts.isParenthesizedTypeNode(node) ? node.type : node;
    const isLoose =
      ts.isFunctionTypeNode(inner) ||
      ts.isConstructorTypeNode(inner) ||
      ts.isConditionalTypeNode(inner) ||
      (separator === ' & ' && ts.isUnionTypeNode(inner));
    const needsParentheses = hasSiblings && isLoose;
    const text = writeTypeText(inner);
    return needsParentheses ? `(${text})` : text;
  });
  return [...new Set(texts)].sort(compareOrdinal).join(separator);
}

/**
 * Writes a reference's type arguments, if it has any.
 *
 * @param typeArguments - the arguments.
 * @returns `<A, B>`, or an empty string.
 */
function writeTypeArguments(typeArguments: ts.NodeArray<ts.TypeNode> | undefined): string {
  return typeArguments === undefined ? '' : `<${typeArguments.map(writeTypeText).join(', ')}>`;
}

/**
 * Writes a parameter list: names, rest and optional markers, and normalised types.
 *
 * @param parameters - the parameters.
 * @returns the comma-joined list, without the parentheses.
 */
function writeParameters(parameters: ts.NodeArray<ts.ParameterDeclaration>): string {
  return parameters
    .map((parameter) => {
      const rest = parameter.dotDotDotToken === undefined ? '' : '...';
      const optional = parameter.questionToken === undefined ? '' : '?';
      const type = parameter.type === undefined ? 'any' : writeTypeText(parameter.type);
      return `${rest}${parameter.name.getText()}${optional}: ${type}`;
    })
    .join(', ');
}

/**
 * Writes an object type literal with its members sorted by text, since member order is not surface.
 *
 * @param node - the literal.
 * @returns `{ a: A; b?: B }`, or `{}`.
 */
function writeTypeLiteral(node: ts.TypeLiteralNode): string {
  const members = node.members.map((member) => {
    const name = member.name === undefined ? '' : member.name.getText();
    const optional = member.questionToken === undefined ? '' : '?';
    if (ts.isPropertySignature(member) && member.type !== undefined) {
      return `${name}${optional}: ${writeTypeText(member.type)}`;
    }
    if (ts.isMethodSignature(member)) {
      const returned = member.type === undefined ? 'any' : writeTypeText(member.type);
      return `${name}${optional}(${writeParameters(member.parameters)}): ${returned}`;
    }
    return member.getText().replace(whitespacePattern, ' ').replace(/;$/, '');
  });
  return members.length === 0 ? '{}' : `{ ${members.sort(compareOrdinal).join('; ')} }`;
}

/**
 * Writes a literal type; a string literal takes double quotes whatever the source used.
 *
 * @param node - the literal type.
 * @returns its text.
 */
function writeLiteral(node: ts.LiteralTypeNode): string {
  return ts.isStringLiteral(node.literal) ? JSON.stringify(node.literal.text) : node.getText();
}

/**
 * Writes a type composed of other types: parentheses, unions, intersections, arrays, type operators
 * and indexed access.
 *
 * @param node - the type node.
 * @returns its text, or `undefined` when it is not of these kinds.
 */
function writeComposedType(node: ts.TypeNode): string | undefined {
  if (ts.isParenthesizedTypeNode(node)) {
    return writeTypeText(node.type);
  }
  if (ts.isUnionTypeNode(node)) {
    return writeSorted(flattenUnion(node), ' | ');
  }
  if (ts.isIntersectionTypeNode(node)) {
    return writeSorted(node.types, ' & ');
  }
  if (ts.isArrayTypeNode(node)) {
    return `Array<${writeTypeText(node.elementType)}>`;
  }
  if (ts.isTypeOperatorNode(node)) {
    return `${ts.tokenToString(node.operator) ?? ''} ${writeTypeText(node.type)}`;
  }
  return ts.isIndexedAccessTypeNode(node)
    ? `${writeTypeText(node.objectType)}[${writeTypeText(node.indexType)}]`
    : undefined;
}

/**
 * Writes a type that names or spells out a type: references, heritage expressions, `typeof`
 * queries, literals, object literals, tuples and function types.
 *
 * @param node - the type node.
 * @returns its text, or `undefined` when it is not of these kinds.
 */
function writeNamedType(node: ts.TypeNode): string | undefined {
  if (ts.isTypeReferenceNode(node)) {
    return `${lastName(node.typeName)}${writeTypeArguments(node.typeArguments)}`;
  }
  if (ts.isExpressionWithTypeArguments(node)) {
    return `${lastName(node.expression)}${writeTypeArguments(node.typeArguments)}`;
  }
  if (ts.isTypeQueryNode(node)) {
    return `typeof ${lastName(node.exprName)}`;
  }
  if (ts.isLiteralTypeNode(node)) {
    return writeLiteral(node);
  }
  if (ts.isTypeLiteralNode(node)) {
    return writeTypeLiteral(node);
  }
  if (ts.isTupleTypeNode(node)) {
    return `[${node.elements.map(writeTypeText).join(', ')}]`;
  }
  return ts.isFunctionTypeNode(node)
    ? `(${writeParameters(node.parameters)}) => ${writeTypeText(node.type)}`
    : undefined;
}

/**
 * Writes one type node's normalised text (see {@link ISurfaceType}).
 *
 * @param node - the type node, from a program or from {@link describeTypeText}'s parse.
 * @returns the text.
 */
export function writeTypeText(node: ts.TypeNode): string {
  return (
    writeComposedType(node) ??
    writeNamedType(node) ??
    node.getText().replace(whitespacePattern, ' ')
  );
}

/**
 * Describes one type node: its normalised text, with a top-level `null` or `undefined` moved into
 * the two flags.
 *
 * @param node - the type node.
 * @returns the surface type.
 */
export function describeTypeNode(node: ts.TypeNode): ISurfaceType {
  const members = flattenUnion(node);
  const isNull = (member: ts.TypeNode): boolean =>
    ts.isLiteralTypeNode(member) && member.literal.kind === ts.SyntaxKind.NullKeyword;
  const isUndefined = (member: ts.TypeNode): boolean =>
    member.kind === ts.SyntaxKind.UndefinedKeyword;
  const rest = members.filter((member) => !isNull(member) && !isUndefined(member));
  return {
    text: rest.length === 0 ? writeTypeText(node) : writeSorted(rest, ' | '),
    isNullable: members.some(isNull),
    isUndefinable: members.some(isUndefined),
  };
}

/**
 * Describes a type given as text, for a type the compiler printed because the source wrote no
 * annotation. The text is parsed as a type, so it goes through the same normaliser as a written type.
 *
 * @param text - the type text.
 * @returns the surface type.
 * @throws SurfaceExtractionException when the text does not parse as one type.
 */
export function describeTypeText(text: string): ISurfaceType {
  const source = ts.createSourceFile(
    'surface-type.ts',
    `type ${parsedAliasName} = ${text};`,
    ts.ScriptTarget.Latest,
    true,
  );
  const [statement] = source.statements;
  if (statement === undefined || !ts.isTypeAliasDeclaration(statement)) {
    throw new SurfaceExtractionException(`The type text "${text}" does not parse as one type.`);
  }
  return describeTypeNode(statement.type);
}
