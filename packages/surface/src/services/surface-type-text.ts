import ts from 'typescript';

import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import type { ISurfaceType } from '../interfaces/i-surface-type.js';

/** A run of whitespace, collapsed to one space in text the normaliser does not rebuild. */
const whitespacePattern = /\s+/g;

/** A member name that needs no quotes. */
const identifierPattern = /^[A-Za-z_$][\w$]*$/;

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
 * Gives the last part of a qualified name: `Shared.Model` gives `Model`. This is how a name reads
 * when nothing resolves it.
 *
 * @param name - the name.
 * @returns its last identifier.
 */
export function writeLastName(name: ts.EntityName | ts.Expression): string {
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
 * Says whether a type node binds more loosely than an operand position (an array element, an
 * indexed object, an operator's operand, a member beside others) allows, and so needs parentheses.
 *
 * @param node - the type node, parentheses removed.
 * @returns `true` for a union, intersection, function, constructor or conditional type.
 */
function isLoose(node: ts.TypeNode): boolean {
  return (
    ts.isUnionTypeNode(node) ||
    ts.isIntersectionTypeNode(node) ||
    ts.isFunctionTypeNode(node) ||
    ts.isConstructorTypeNode(node) ||
    ts.isConditionalTypeNode(node)
  );
}

/**
 * Writes a type-literal member's name: an identifier or a string that would be one reads bare, any
 * other string in double quotes, so `'a'`, `"a"` and `a` read the same.
 *
 * @param name - the member's name node.
 * @returns the name.
 */
function writeMemberName(name: ts.PropertyName): string {
  const text = ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : name.getText();
  return identifierPattern.test(text) || !ts.isStringLiteral(name) ? text : JSON.stringify(text);
}

/**
 * Writes a type-literal member's name with its optional marker.
 *
 * @param member - the member.
 * @returns for example `a?`, or an empty string for an unnamed member.
 */
function writeElementName(member: ts.TypeElement): string {
  const name = member.name === undefined ? '' : writeMemberName(member.name);
  return member.questionToken === undefined ? name : `${name}?`;
}

/**
 * Writes type nodes as normalised text (see {@link ISurfaceType}).
 *
 * @remarks
 * A type reference reads as what {@link nameReference} gives for it. The extractor resolves it to the
 * declaration it names, so two same-named types in different namespaces read differently; with no
 * resolver, a reference reads as its last name.
 */
export class TypeTextWriter {
  /**
   * @param nameReference - gives the text of a referenced name.
   */
  constructor(
    private readonly nameReference: (name: ts.EntityName | ts.Expression) => string = writeLastName,
  ) {}

  /**
   * Describes one type node: its normalised text, with a top-level `null` or `undefined` moved
   * into the two flags.
   *
   * @param node - the type node.
   * @returns the surface type.
   */
  describe(node: ts.TypeNode): ISurfaceType {
    const members = flattenUnion(node);
    const isNull = (member: ts.TypeNode): boolean =>
      ts.isLiteralTypeNode(member) && member.literal.kind === ts.SyntaxKind.NullKeyword;
    const isUndefined = (member: ts.TypeNode): boolean =>
      member.kind === ts.SyntaxKind.UndefinedKeyword;
    const rest = members.filter((member) => !isNull(member) && !isUndefined(member));
    return {
      text: rest.length === 0 ? this.write(node) : this.writeSorted(rest, ' | '),
      isNullable: members.some(isNull),
      isUndefinable: members.some(isUndefined),
    };
  }

  /**
   * Writes one type node's normalised text.
   *
   * @param node - the type node.
   * @returns the text.
   */
  write(node: ts.TypeNode): string {
    return (
      this.writeComposedType(node) ??
      this.writeNamedType(node) ??
      node.getText().replace(whitespacePattern, ' ')
    );
  }

  /**
   * Writes a type in an operand position, in parentheses when it binds more loosely.
   *
   * @param node - the type node.
   * @returns the text.
   */
  private writeOperand(node: ts.TypeNode): string {
    const inner = ts.isParenthesizedTypeNode(node) ? node.type : node;
    return isLoose(inner) ? `(${this.write(inner)})` : this.write(inner);
  }

  /**
   * Writes types joined by an operator, sorted and each once, each in parentheses where it would
   * otherwise bind differently.
   *
   * @param nodes - the member types.
   * @param separator - ` | ` or ` & `.
   * @returns the joined text.
   */
  private writeSorted(nodes: readonly ts.TypeNode[], separator: string): string {
    const texts = nodes.map((node) =>
      nodes.length > 1 ? this.writeOperand(node) : this.write(node),
    );
    return [...new Set(texts)].sort(compareOrdinal).join(separator);
  }

  /**
   * Writes a reference's type arguments, if it has any.
   *
   * @param typeArguments - the arguments.
   * @returns `<A, B>`, or an empty string.
   */
  private writeTypeArguments(typeArguments: ts.NodeArray<ts.TypeNode> | undefined): string {
    return typeArguments === undefined
      ? ''
      : `<${typeArguments.map((argument) => this.write(argument)).join(', ')}>`;
  }

  /**
   * Writes a signature as `(params) => return`. Parameter names are left out: a caller passes
   * arguments by position, so they are not surface.
   *
   * @param parameters - the parameters.
   * @param returned - the return type node, if written.
   * @returns the signature text.
   */
  private writeSignature(
    parameters: ts.NodeArray<ts.ParameterDeclaration>,
    returned: ts.TypeNode | undefined,
  ): string {
    const written = parameters.map((parameter) => {
      const rest = parameter.dotDotDotToken === undefined ? '' : '...';
      const optional = parameter.questionToken === undefined ? '' : '?';
      const type = parameter.type === undefined ? 'any' : this.write(parameter.type);
      return `${rest}${optional}${type}`;
    });
    return `(${written.join(', ')}) => ${returned === undefined ? 'any' : this.write(returned)}`;
  }

  /**
   * Writes one member of an object type literal.
   *
   * @param member - the member.
   * @returns its text.
   */
  private writeTypeElement(member: ts.TypeElement): string {
    const isReadonly = (ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Readonly) !== 0;
    const prefix = isReadonly ? 'readonly ' : '';
    if (ts.isPropertySignature(member) && member.type !== undefined) {
      return `${prefix}${writeElementName(member)}: ${this.write(member.type)}`;
    }
    if (ts.isMethodSignature(member) || ts.isCallSignatureDeclaration(member)) {
      return `${writeElementName(member)}${this.writeSignature(member.parameters, member.type)}`;
    }
    if (ts.isIndexSignatureDeclaration(member)) {
      const keys = member.parameters.map((parameter) =>
        parameter.type === undefined ? 'any' : this.write(parameter.type),
      );
      return `${prefix}[${keys.join(', ')}]: ${this.write(member.type)}`;
    }
    return member.getText().replace(whitespacePattern, ' ').replace(/;$/, '');
  }

  /**
   * Writes an object type literal with its members sorted, since member order is not surface. A
   * literal whose only member is a string index signature reads as `Record<string, T>`.
   *
   * @param node - the literal.
   * @returns `{ a: A; b?: B }`, `Record<string, T>` or `{}`.
   */
  private writeTypeLiteral(node: ts.TypeLiteralNode): string {
    const [only] = node.members;
    const isRecord =
      node.members.length === 1 &&
      only !== undefined &&
      ts.isIndexSignatureDeclaration(only) &&
      only.parameters[0]?.type?.kind === ts.SyntaxKind.StringKeyword;
    if (isRecord) {
      return `Record<string, ${this.write(only.type)}>`;
    }
    const members = node.members.map((member) => this.writeTypeElement(member));
    return members.length === 0 ? '{}' : `{ ${members.sort(compareOrdinal).join('; ')} }`;
  }

  /**
   * Writes a type operator; `readonly T[]` reads as `ReadonlyArray<T>`.
   *
   * @param node - the operator type.
   * @returns its text.
   */
  private writeTypeOperator(node: ts.TypeOperatorNode): string {
    const operand = ts.isParenthesizedTypeNode(node.type) ? node.type.type : node.type;
    if (node.operator === ts.SyntaxKind.ReadonlyKeyword && ts.isArrayTypeNode(operand)) {
      return `ReadonlyArray<${this.write(operand.elementType)}>`;
    }
    return `${ts.tokenToString(node.operator) ?? ''} ${this.writeOperand(node.type)}`;
  }

  /**
   * Writes a type composed of other types: parentheses, unions, intersections, arrays, type
   * operators, tuples and indexed access.
   *
   * @param node - the type node.
   * @returns its text, or `undefined` when it is not of these kinds.
   */
  private writeComposedType(node: ts.TypeNode): string | undefined {
    if (ts.isParenthesizedTypeNode(node)) {
      return this.write(node.type);
    }
    if (ts.isUnionTypeNode(node)) {
      return this.writeSorted(flattenUnion(node), ' | ');
    }
    if (ts.isIntersectionTypeNode(node)) {
      return this.writeSorted(node.types, ' & ');
    }
    if (ts.isArrayTypeNode(node)) {
      return `Array<${this.write(node.elementType)}>`;
    }
    if (ts.isTypeOperatorNode(node)) {
      return this.writeTypeOperator(node);
    }
    if (ts.isTupleTypeNode(node)) {
      return `[${node.elements.map((element) => this.write(element)).join(', ')}]`;
    }
    return ts.isIndexedAccessTypeNode(node)
      ? `${this.writeOperand(node.objectType)}[${this.write(node.indexType)}]`
      : undefined;
  }

  /**
   * Writes a type that names or spells out a type: references, heritage expressions, `typeof`
   * queries, literals, object literals and function types.
   *
   * @param node - the type node.
   * @returns its text, or `undefined` when it is not of these kinds.
   */
  private writeNamedType(node: ts.TypeNode): string | undefined {
    if (ts.isTypeReferenceNode(node)) {
      return `${this.nameReference(node.typeName)}${this.writeTypeArguments(node.typeArguments)}`;
    }
    if (ts.isExpressionWithTypeArguments(node)) {
      return `${this.nameReference(node.expression)}${this.writeTypeArguments(node.typeArguments)}`;
    }
    if (ts.isTypeQueryNode(node)) {
      return `typeof ${this.nameReference(node.exprName)}`;
    }
    if (ts.isLiteralTypeNode(node)) {
      return ts.isStringLiteral(node.literal) ? JSON.stringify(node.literal.text) : node.getText();
    }
    if (ts.isTypeLiteralNode(node)) {
      return this.writeTypeLiteral(node);
    }
    return ts.isFunctionTypeNode(node)
      ? this.writeSignature(node.parameters, node.type)
      : undefined;
  }
}

/** The writer for parsed type text, whose references nothing resolves. */
const unresolvedWriter = new TypeTextWriter();

/**
 * Describes a type given as text, for a type the compiler printed because the source wrote no
 * annotation. The text is parsed as a type, so it goes through the same normaliser as a written type;
 * its references read as their last names, since a parsed node belongs to no program.
 *
 * @param text - the type text.
 * @returns the surface type.
 * @throws SurfaceExtractionException when the text does not parse as exactly one type.
 */
export function describeTypeText(text: string): ISurfaceType {
  const sourceText = `type ${parsedAliasName} = ${text};`;
  const parseErrors = ts.transpileModule(sourceText, { reportDiagnostics: true }).diagnostics ?? [];
  const source = ts.createSourceFile('surface-type.ts', sourceText, ts.ScriptTarget.Latest, true);
  const [statement] = source.statements;
  if (
    parseErrors.length > 0 ||
    source.statements.length !== 1 ||
    statement === undefined ||
    !ts.isTypeAliasDeclaration(statement)
  ) {
    throw new SurfaceExtractionException(`The type text "${text}" does not parse as one type.`);
  }
  return unresolvedWriter.describe(statement.type);
}
