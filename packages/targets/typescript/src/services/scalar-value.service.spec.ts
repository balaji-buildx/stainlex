import {
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  PrimitiveKind,
  TypeReferenceKind,
  noValueConstraints,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { LiteralTypeService } from './literal-type.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarValueService } from './scalar-value.service.js';

const service = new ScalarValueService(
  new LiteralTypeService(),
  new PatternValueService(new PatternCharacterService()),
);

/** Builds a primitive with a format and constraints. */
function primitive(
  kind: PrimitiveKind,
  format: string | null,
  constraints: Partial<IValueConstraintsModel> | null,
): IPrimitiveTypeReference {
  return {
    kind: TypeReferenceKind.primitive,
    primitive: kind,
    format,
    constraints: constraints === null ? null : { ...noValueConstraints, ...constraints },
    isNullable: false,
    isRecursionCut: false,
  };
}

describe('ScalarValueService', () => {
  describe('numbers', () => {
    it('gives 0 when it is in bounds and when nothing bounds it', () => {
      expect(service.derivePrimitive(primitive(PrimitiveKind.integer, null, null), 'n')).toBe(0);
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: -5, maximum: 5 }),
          'n',
        ),
      ).toBe(0);
    });

    it('gives the inclusive bound when 0 is out of bounds: a limit with minimum 1 gets 1', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: 1, maximum: 100 }),
          'limit',
        ),
      ).toBe(1);
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.integer, null, { maximum: -3 }), 'n'),
      ).toBe(-3);
    });

    it('gives an integer an exclusive bound plus one', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: 0, isMinimumExclusive: true }),
          'n',
        ),
      ).toBe(1);
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { maximum: 0, isMaximumExclusive: true }),
          'n',
        ),
      ).toBe(-1);
    });

    it('gives a number the midpoint between exclusive bounds, and the bound plus one with only one', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.number, null, {
            minimum: 0,
            maximum: 1,
            isMinimumExclusive: true,
            isMaximumExclusive: true,
          }),
          'ratio',
        ),
      ).toBe(0.5);
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.number, null, { minimum: 0, isMinimumExclusive: true }),
          'ratio',
        ),
      ).toBe(1);
    });

    it('gives an integer the next whole number inside fractional bounds', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: 0.5, maximum: 3.5 }),
          'n',
        ),
      ).toBe(1);
    });

    it('gives null when the bounds cross, or leave no integer', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: 5, maximum: 2 }),
          'n',
        ),
      ).toBeNull();
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.integer, null, { minimum: 0.2, maximum: 0.8 }),
          'n',
        ),
      ).toBeNull();
    });
  });

  describe('strings', () => {
    it.each([
      ['uri', 'https://example.com'],
      ['email', 'user@example.com'],
      ['uuid', '00000000-0000-4000-8000-000000000000'],
      ['date', '2024-01-01'],
      ['date-time', '2024-01-01T00:00:00Z'],
    ])('gives a %s format its value', (format, expected) => {
      expect(service.derivePrimitive(primitive(PrimitiveKind.string, format, null), 'any')).toBe(
        expected,
      );
    });

    it.each([
      ['uri', 30, 'https://example.com/aaaaaaaaaa'],
      ['email', 20, 'userxxxx@example.com'],
    ])('lengthens a %s to its minimum length (task 500)', (format, minLength, expected) => {
      const type = primitive(PrimitiveKind.string, format, { minLength });

      expect(service.derivePrimitive(type, 'any')).toBe(expected);
    });

    it('holds a uri and an email to both lengths, and gives no value when they cross', () => {
      const bounds = { minLength: 25, maxLength: 30 };
      const crossed = primitive(PrimitiveKind.string, 'uri', { minLength: 30, maxLength: 10 });

      expect(service.derivePrimitive(primitive(PrimitiveKind.string, 'uri', bounds), 'any')).toBe(
        'https://example.com/aaaaa',
      );
      expect(service.derivePrimitive(primitive(PrimitiveKind.string, 'email', bounds), 'any')).toBe(
        'userxxxxxxxxx@example.com',
      );
      expect(service.derivePrimitive(crossed, 'any')).toBeNull();
    });

    it('does not pad an email past the 64 characters a local part may have', () => {
      const type = primitive(PrimitiveKind.string, 'email', { minLength: 100 });

      expect(service.derivePrimitive(type, 'any')).toBeNull();
    });

    it('still gives no value for a uri whose maximum length is below its value', () => {
      const type = primitive(PrimitiveKind.string, 'uri', { maxLength: 5 });

      expect(service.derivePrimitive(type, 'any')).toBeNull();
    });

    // The literals are stainlex's own, UNCONFIRMED against Stainless: hostname example.com, ipv4 in
    // TEST-NET-1 (RFC 5737), ipv6 in the documentation prefix (RFC 3849), and base64 of zero bytes.
    it.each([
      ['hostname', 'example.com'],
      ['ipv4', '192.0.2.1'],
      ['ipv6', '2001:db8::1'],
      ['byte', 'AAAA'],
    ])('gives a %s format its value (C1)', (format, expected) => {
      expect(service.derivePrimitive(primitive(PrimitiveKind.string, format, null), 'any')).toBe(
        expected,
      );
    });

    it('pads a byte value with A to whole groups of four for the minimum length, and refuses a maximum below it', () => {
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.string, 'byte', { minLength: 5 }), 'x'),
      ).toBe('AAAAAAAA');
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.string, 'byte', { minLength: 8 }), 'x'),
      ).toBe('AAAAAAAA');
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.string, 'byte', { maxLength: 3 }), 'x'),
      ).toBeNull();
    });

    it('gives the name for a format it has no value for', () => {
      expect(service.derivePrimitive(primitive(PrimitiveKind.string, 'binary', null), 'file')).toBe(
        'file',
      );
    });

    it('pads the name with x to the minimum length and cuts it to the maximum', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { minLength: 6, maxLength: 8 }),
          'label',
        ),
      ).toBe('labelx');
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.string, null, { maxLength: 3 }), 'label'),
      ).toBe('lab');
    });

    it('takes its own name when the pattern accepts it within the lengths, else generates one (T9)', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { pattern: '^[^,&]*$' }),
          'tag',
        ),
      ).toBe('tag');
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { pattern: '^[^,&]*$' }),
          'a,b',
        ),
      ).toBe(' ');
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { pattern: '^[a-z]+$', minLength: 8 }),
          'slug',
        ),
      ).toBe('aaaaaaaa');
    });

    it('keeps a sibling format: the format value that the pattern accepts wins over the name (T9)', () => {
      const base64 = '^[A-Za-z0-9+/]*={0,2}$';
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, 'byte', { pattern: base64 }),
          'content',
        ),
      ).toBe('AAAA');
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, 'email', { pattern: '^[a-z]+@example[.]com$' }),
          'contact',
        ),
      ).toBe('user@example.com');
    });

    it('lets a pattern win over a format, and holds it to the lengths', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, 'email', { pattern: '^[A-Z]{3}-\\d{4}$' }),
          'code',
        ),
      ).toBe('AAA-0000');
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { pattern: '^[a-z]+$', minLength: 8 }),
          'slug',
        ),
      ).toBe('aaaaaaaa');
    });

    it('gives null for a pattern with no value, crossed lengths, or a format outside the lengths', () => {
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { pattern: '^(?=b)a$' }),
          'code',
        ),
      ).toBeNull();
      expect(
        service.derivePrimitive(
          primitive(PrimitiveKind.string, null, { minLength: 5, maxLength: 3 }),
          'x',
        ),
      ).toBeNull();
      expect(
        service.derivePrimitive(primitive(PrimitiveKind.string, 'date', { maxLength: 4 }), 'x'),
      ).toBeNull();
    });

    it('names why no value satisfies a pattern, and why none satisfies bounds', () => {
      expect(
        service.describeUnsatisfiable(
          primitive(PrimitiveKind.string, null, { pattern: '^(?=b)a$' }),
        ),
      ).toBe(
        'a string whose pattern ^(?=b)a$ holds a lookaround or a construct the generator writes no value for',
      );
      expect(
        service.describeUnsatisfiable(
          primitive(PrimitiveKind.string, null, { pattern: '^[a-z]{3}$', minLength: 5 }),
        ),
      ).toBe(
        'a string whose pattern ^[a-z]{3}$ has no value the generator reaches between minLength 5 and maxLength none',
      );
      expect(
        service.describeUnsatisfiable(
          primitive(PrimitiveKind.string, null, { pattern: '^a\\bb$' }),
        ),
      ).toBe('a string whose pattern ^a\\bb$ refuses the value the generator writes for it');
      expect(
        service.describeUnsatisfiable(primitive(PrimitiveKind.integer, null, { minimum: 5 })),
      ).toBe('a schema of type integer whose bounds leave no value a test can send');
    });
  });
});
