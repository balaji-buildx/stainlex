import type { IConstantTypeReference, IEnumTypeReference } from '@stainlex/sdk-model';

/**
 * Writes the literal types of the SDK model's enums and constants as TypeScript (F21, F19).
 *
 * @remarks
 * An enum is a union of its members' literals in spec order and a constant is one literal, as the
 * reference SDK writes them (`StopReason`, `type: 'message'`). A member's `name`, `description` and
 * `deprecation` change no output: the reference SDK writes none on literals. Neither type is
 * widened with `(string & {})` here; that belongs to a union of an enum and its open primitive.
 * Both methods write the type without `| null`, which `TypeDeclarationService.renderType` adds.
 */
export class LiteralTypeService {
  /**
   * Writes a constant's value as a TypeScript literal: a string single-quoted, as the formatter
   * would write it.
   *
   * @param value - the constant's or the enum member's value.
   * @returns the literal, for example `'model'`, `3` or `true`.
   */
  renderLiteral(value: string | number | boolean): string {
    return typeof value === 'string' ? `'${value.replace(/[\\']/g, '\\$&')}'` : String(value);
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
}
