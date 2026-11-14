import {
  type IParameterModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IPythonTestValueContext } from '../interfaces/i-python-test-value-context.js';
import type { PythonScalarValueService } from './python-scalar-value.service.js';

/** The JavaScript type of a primitive's example, by its kind. */
const exampleTypes: ReadonlyMap<PrimitiveKind, string> = new Map([
  [PrimitiveKind.string, 'string'],
  [PrimitiveKind.boolean, 'boolean'],
  [PrimitiveKind.number, 'number'],
  [PrimitiveKind.integer, 'number'],
]);

/**
 * Takes a spec example as a generated test's value, or refuses it (F35, M2c task 123; ON-67):
 * - a scalar example is taken when it is of the type's kind, an enum member, an integer for an
 *   integer, within its bounds and lengths, and needs no rule not derived yet (`findScalarRefusal`:
 *   a `pattern`, the `byte` format, a value cut by recursion);
 * - a list example is taken when its length is within `minItems` and `maxItems` and every item is;
 * - an object example, or a list holding one, needs object-example validation, which is not applied.
 * An example that fails any check is refused, never replaced by a derived value, so nothing the spec
 * contradicts is written. Example format shapes (a `date-time` example that is no date-time) are not
 * checked (task 474).
 */
export class PythonTestExampleService {
  /**
   * @param pythonScalarValueService - checks bounds, lengths and item counts, and writes literals.
   */
  constructor(private readonly pythonScalarValueService: PythonScalarValueService) {}

  /**
   * Writes an example, or records why it is refused.
   *
   * @param type - the type the example documents.
   * @param name - the argument or property, which names a refusal.
   * @param example - the spec example, not `null`.
   * @param context - where refusals are recorded.
   * @returns the example as Python, or `null` when it is refused.
   */
  renderExample(
    type: TypeReference,
    name: string,
    example: NonNullable<IParameterModel['example']>,
    context: IPythonTestValueContext,
  ): string | null {
    const refusal = this.findExampleRefusal(type, example);
    if (refusal !== null) {
      context.refusals.push(`${name}: ${refusal}`);
      return null;
    }
    if (example instanceof Array && type.kind === TypeReferenceKind.array) {
      const items = example.map((item) =>
        item === null ? null : this.renderExample(type.items, name, item, context),
      );
      return items.every((item) => item !== null) ? `[${items.join(', ')}]` : null;
    }
    return typeof example === 'object'
      ? null
      : this.pythonScalarValueService.renderLiteral(example);
  }

  /** Why an example cannot be taken as it is, or `null` when it can (its list items checked apart). */
  private findExampleRefusal(
    type: TypeReference,
    example: NonNullable<IParameterModel['example']>,
  ): string | null {
    if (this.holdsObject(example)) {
      return 'an object example, which needs object-example validation';
    }
    if (example instanceof Array) {
      return this.findListExampleRefusal(type, example);
    }
    if (type.kind === TypeReferenceKind.primitive) {
      const scalarRefusal = this.pythonScalarValueService.findScalarRefusal(type);
      if (scalarRefusal !== null) {
        return `an example of ${scalarRefusal}`;
      }
    }
    return this.isScalarOfType(type, example) ? null : 'an example the schema refuses';
  }

  /** Why a list example cannot be taken: not a list type, a `null` item, or outside its item counts. */
  private findListExampleRefusal(
    type: TypeReference,
    example: ReadonlyArray<IParameterModel['example']>,
  ): string | null {
    const isFitting =
      type.kind === TypeReferenceKind.array &&
      !example.includes(null) &&
      this.pythonScalarValueService.isWithinItemCounts(type, example.length);
    return isFitting ? null : 'a list example the schema refuses';
  }

  /** Whether an example is, or a list holds, an object. */
  private holdsObject(example: IParameterModel['example']): boolean {
    if (example instanceof Array) {
      return example.some((item) => this.holdsObject(item));
    }
    return typeof example === 'object' && example !== null;
  }

  /** Whether a scalar example is one the type accepts: its kind and bounds, or an enum member. */
  private isScalarOfType(
    type: TypeReference,
    example: NonNullable<IParameterModel['example']>,
  ): boolean {
    if (type.kind === TypeReferenceKind.enum) {
      return type.members.some(({ value }) => value === example);
    }
    if (type.kind !== TypeReferenceKind.primitive) {
      return false;
    }
    const isKind = typeof example === exampleTypes.get(type.primitive);
    const isInteger = type.primitive !== PrimitiveKind.integer || Number.isInteger(example);
    const isBounded =
      typeof example !== 'string' && typeof example !== 'number'
        ? true
        : this.pythonScalarValueService.isWithinConstraints(type.constraints, example);
    return isKind && isInteger && isBounded;
  }
}
