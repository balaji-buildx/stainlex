import { PrimitiveKind, TypeReferenceKind, type IEnumTypeReference } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { LiteralTypeService } from './literal-type.service.js';

const service = new LiteralTypeService();

/**
 * Builds an enum of the given scalar values, whose members carry a name, a description and a
 * deprecation that must not reach the output.
 */
function buildEnum(
  primitive: PrimitiveKind,
  values: ReadonlyArray<string | number | boolean>,
): IEnumTypeReference {
  return {
    kind: TypeReferenceKind.enum,
    primitive,
    members: values.map((value) => ({
      value,
      name: `Renamed${String(value)}`,
      description: 'a described member',
      deprecation: 'a deprecated member',
    })),
    isNullable: true,
    isNominal: false,
  };
}

describe('LiteralTypeService', () => {
  it("writes an enum [end_turn, max_tokens] as 'end_turn' | 'max_tokens', in member order and without null", () => {
    expect(service.renderEnum(buildEnum(PrimitiveKind.string, ['end_turn', 'max_tokens']))).toBe(
      "'end_turn' | 'max_tokens'",
    );
    expect(service.renderEnum(buildEnum(PrimitiveKind.string, ['max_tokens', 'end_turn']))).toBe(
      "'max_tokens' | 'end_turn'",
    );
  });

  it('writes a number enum and a string enum needing escapes as their literals', () => {
    expect(service.renderEnum(buildEnum(PrimitiveKind.integer, [1, 2, 3]))).toBe('1 | 2 | 3');
    expect(service.renderEnum(buildEnum(PrimitiveKind.string, ["it's", 'a\\b']))).toBe(
      "'it\\'s' | 'a\\\\b'",
    );
  });

  it('writes a constant as its one literal', () => {
    const constant = {
      kind: TypeReferenceKind.constant,
      isNullable: false,
      isNominal: false,
    } as const;

    expect(service.renderConstant({ ...constant, value: 'model' })).toBe("'model'");
    expect(service.renderConstant({ ...constant, value: 3 })).toBe('3');
    expect(service.renderConstant({ ...constant, value: true })).toBe('true');
  });
});
