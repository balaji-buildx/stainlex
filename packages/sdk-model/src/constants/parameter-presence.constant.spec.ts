import { describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import {
  isHeaderSentByMethod,
  isParamsField,
  isPositionalArgument,
} from './parameter-presence.constant.js';

/** A required string parameter, in the params object unless `isPositional` says otherwise. */
const plain: Parameters<typeof isParamsField>[0] = {
  type: {
    kind: TypeReferenceKind.primitive,
    primitive: PrimitiveKind.string,
    format: null,
    constraints: null,
    isNullable: false,
    isRecursionCut: false,
  },
  isRequired: true,
  isSoftRequired: false,
  isPositional: false,
  isClientManaged: false,
};

/** A required `x-stainless-const` constant, which the SDK fills in. */
const filled: Parameters<typeof isParamsField>[0] = {
  ...plain,
  type: {
    kind: TypeReferenceKind.constant,
    value: 'v1',
    isNullable: false,
    isNominal: false,
    isAutoFilled: true,
  },
};

describe('isParamsField and isPositionalArgument', () => {
  it('puts a non-positional parameter in the params object, not among the arguments', () => {
    expect(isParamsField(plain)).toBe(true);
    expect(isPositionalArgument(plain)).toBe(false);
  });

  it('makes a positional parameter an argument, not a params field', () => {
    expect(isParamsField({ ...plain, isPositional: true })).toBe(false);
    expect(isPositionalArgument({ ...plain, isPositional: true })).toBe(true);
  });

  it('leaves a constant the SDK fills in out of both, positional or not', () => {
    expect(isParamsField(filled)).toBe(false);
    expect(isPositionalArgument(filled)).toBe(false);
    expect(isParamsField({ ...filled, isPositional: true })).toBe(false);
    expect(isPositionalArgument({ ...filled, isPositional: true })).toBe(false);
  });
});

describe('a header the client sends on every request (OD-59)', () => {
  /** A header parameter the client sends itself, such as `anthropic-version`. */
  const clientManaged = { ...plain, isClientManaged: true };

  it('is neither a params field nor a positional argument', () => {
    expect(isParamsField(clientManaged)).toBe(false);
    expect(isPositionalArgument({ ...clientManaged, isPositional: true })).toBe(false);
  });

  it('is not sent by the method, unless it is a constant the method fills in', () => {
    const header = ParameterLocation.header;

    expect(isHeaderSentByMethod({ ...plain, location: header })).toBe(true);
    expect(isHeaderSentByMethod({ ...clientManaged, location: header })).toBe(false);
    expect(isHeaderSentByMethod({ ...filled, isClientManaged: true, location: header })).toBe(true);
    expect(isHeaderSentByMethod({ ...plain, location: ParameterLocation.query })).toBe(false);
  });
});
