import {
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IUnionTypeReference,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';

/** The open string a union of string literals ends with, so an editor still offers the literals. */
const openStringType = '(string & {})';

/** The characters a single-quoted TypeScript string cannot hold raw, each with the escape that writes it. */
const stringLiteralEscapes: ReadonlyMap<string, string> = new Map([
  ['\\', '\\\\'],
  ["'", "\\'"],
  ['\n', '\\n'],
  ['\r', '\\r'],
  ['\t', '\\t'],
  [' ', '\\u2028'],
  [' ', '\\u2029'],
]);

/**
 * Writes one character of a string literal: its named escape, a hexadecimal escape for any other
 * control character, or the character itself.
 *
 * @param character - one UTF-16 code unit of the string.
 * @returns the text to write in its place.
 */
function escapeStringCharacter(character: string): string {
  const escape = stringLiteralEscapes.get(character);
  if (escape !== undefined) {
    return escape;
  }
  const codeUnit = character.charCodeAt(0);
  return codeUnit < 0x20 || codeUnit === 0x7f
    ? `\\x${codeUnit.toString(16).padStart(2, '0')}`
    : character;
}

/**
 * Writes the literal types of the SDK model's enums and constants as TypeScript (F21, F19).
 *
 * @remarks
 * An enum is a union of its members' literals in spec order and a constant is one literal, as the
 * reference SDK writes them (`StopReason`, `type: 'message'`). A member's `name`, `description` and
 * `deprecation` change no output: the reference SDK writes none on literals. Neither type is
 * widened with `(string & {})` on its own; that belongs to a union of string literals and the
 * string primitive, written by `renderUnion` (`Model` in the reference SDK). All three methods write
 * the type without `| null`, which `TypeDeclarationService.renderType` adds.
 */
export class LiteralTypeService {
  /**
   * Writes a value as a TypeScript literal: a string single-quoted, as the formatter would write it.
   * This is the one renderer for every string the generator writes into source: constants, enum
   * members, test values and README examples.
   *
   * @remarks
   * A string is escaped so it round-trips whatever it holds: backslashes, single quotes, newlines,
   * carriage returns, tabs, other control characters and U+2028/U+2029, which end a line in older
   * parsers. A `${` is inert in a single-quoted string, so it needs no escape.
   *
   * @param value - the constant's, the enum member's, the test value's or the example's value.
   * @returns the literal, for example `'model'`, `3` or `true`.
   */
  renderLiteral(value: string | number | boolean): string {
    return typeof value === 'string'
      ? `'${Array.from(value, escapeStringCharacter).join('')}'`
      : String(value);
  }

  /**
   * Writes an enum as a union of its members' literals, without `| null`.
   *
   * @param reference - the enum; its members never include `null`.
   * @returns the union in member order, for example `'end_turn' | 'max_tokens'`.
   */
  renderEnum(reference: IEnumTypeReference): string {
    return reference.members.map(({ value }) => this.renderLiteral(value)).join(' | ');
  }

  /**
   * Writes a constant as its one literal, without `| null`.
   *
   * @param reference - the constant.
   * @returns the literal, for example `'model'`.
   */
  renderConstant(reference: IConstantTypeReference): string {
    return this.renderLiteral(reference.value);
  }

  /**
   * Writes a union as its variants' types joined by ` | `, in spec order.
   *
   * @remarks
   * A union of string literals (an enum of strings, or string constants) and the string primitive
   * writes the literals first and `(string & {})` last, where the spec lists the string, as the
   * reference SDK writes `Model`; the other variants keep their spec order between them. A plain enum
   * is never widened. Only the string primitive is widened: no source shows another (UNCONFIRMED,
   * D38).
   *
   * A nullable variant is written without its own `| null`: the union takes one, at the very end,
   * after `(string & {})` in the widened form.
   *
   * @param reference - the union.
   * @param renderer - writes each variant's type.
   * @param scope - where the union is written, which its variants are written in.
   * @returns the union without `| null` when the union is itself nullable (`renderType` adds it),
   *   else with one when any variant is nullable; for example `'a' | 'b' | (string & {})`.
   */
  renderUnion(reference: IUnionTypeReference, renderer: ITypeRenderer, scope: ITypeScope): string {
    const types = reference.variants.map(({ type }) => type);
    const nullSuffix =
      !reference.isNullable && types.some((type) => type.isNullable) ? ' | null' : '';
    const render = (list: readonly TypeReference[]): string[] =>
      list.map((type) => renderer.renderType({ ...type, isNullable: false }, scope));
    const literals = types.filter((type) => this.isStringLiteral(type));
    const openStrings = types.filter((type) => this.isOpenString(type));
    if (literals.length === 0 || openStrings.length === 0) {
      return `${render(types).join(' | ')}${nullSuffix}`;
    }
    const others = types.filter((type) => !literals.includes(type) && !openStrings.includes(type));
    return `${[...render([...literals, ...others]), openStringType].join(' | ')}${nullSuffix}`;
  }

  /** Whether a type is an enum of strings or a string constant. */
  private isStringLiteral(type: TypeReference): boolean {
    return (
      (type.kind === TypeReferenceKind.enum && type.primitive === PrimitiveKind.string) ||
      (type.kind === TypeReferenceKind.constant && typeof type.value === 'string')
    );
  }

  /** Whether a type is the string primitive, the open type a string literal union widens to. */
  private isOpenString(type: TypeReference): boolean {
    return type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.string;
  }
}
