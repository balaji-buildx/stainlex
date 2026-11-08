import { runInNewContext } from 'node:vm';

import {
  ModelNamingService,
  PrimitiveKind,
  TypeReferenceKind,
  type IEnumTypeReference,
  type IPrimitiveTypeReference,
  type IUnionTypeReference,
  type TypeReference,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { TypePosition } from '../enums/type-position.enum.js';
import { ComposedTypeService } from './composed-type.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
import { TypeDeclarationService } from './type-declaration.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const service = new LiteralTypeService();
const typePositionService = new TypePositionService(
  new TypeScriptNamingService(new ModelNamingService()),
);
const responseTypeScope = typePositionService.buildScope(TypePosition.response, []);
const renderer = new TypeDeclarationService({
  sourceFileRendererService: new SourceFileRendererService(),
  typeScriptNamingService: new TypeScriptNamingService(new ModelNamingService()),
  nestedTypeDeclarationService: new NestedTypeDeclarationService(new SourceFileRendererService()),
  literalTypeService: service,
  composedTypeService: new ComposedTypeService(
    typePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
  indexSignatureService: new IndexSignatureService(),
  typePositionService,
});
const primitive = (kind: PrimitiveKind): IPrimitiveTypeReference => ({
  kind: TypeReferenceKind.primitive,
  primitive: kind,
  format: null,
  constraints: null,
  isNullable: false,
  isRecursionCut: false,
});

/** Builds a union of the types, each its own variant, in the order given. */
function buildUnion(...types: readonly TypeReference[]): IUnionTypeReference {
  return {
    kind: TypeReferenceKind.union,
    variants: types.map((type, index) => ({
      name: `Variant${String(index)}`,
      type,
      discriminatorValue: null,
      deprecation: null,
      reference: null,
      excludedTargets: [],
      namingOverrides: [],
    })),
    discriminatorProperty: null,
    isExclusive: false,
    isNullable: false,
    namingOverrides: [],
  };
}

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
    namingOverrides: [],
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

  it('escapes newlines, carriage returns, tabs, control characters and U+2028/U+2029 so the literal round-trips', () => {
    const value = "a\nb\rc\td\\e'f\u2028g\u2029h\u0000i$" + '{x}';

    const literal = service.renderLiteral(value);

    expect(literal).not.toMatch(/[\n\r\t\u2028\u2029]/);
    expect(runInNewContext(literal)).toBe(value);
  });

  it('writes a constant as its one literal', () => {
    const constant = {
      kind: TypeReferenceKind.constant,
      isNullable: false,
      isNominal: false,
      isAutoFilled: false,
    } as const;

    expect(service.renderConstant({ ...constant, value: 'model' })).toBe("'model'");
    expect(service.renderConstant({ ...constant, value: 3 })).toBe('3');
    expect(service.renderConstant({ ...constant, value: true })).toBe('true');
  });

  it("anyOf [string, enum] writes 'a' | 'b' | (string & {}), the literals first and the string last", () => {
    const union = buildUnion(primitive(PrimitiveKind.string), {
      ...buildEnum(PrimitiveKind.string, ['a', 'b']),
      isNullable: false,
    });

    expect(service.renderUnion(union, renderer, responseTypeScope)).toBe(
      "'a' | 'b' | (string & {})",
    );
  });

  it('a union of string constants and the string primitive is widened, other variants in spec order between', () => {
    const constant = (value: string): TypeReference => ({
      kind: TypeReferenceKind.constant,
      value,
      isNullable: false,
      isNominal: false,
      isAutoFilled: false,
    });
    const union = buildUnion(
      primitive(PrimitiveKind.string),
      primitive(PrimitiveKind.boolean),
      constant('on'),
      constant('off'),
    );

    expect(service.renderUnion(union, renderer, responseTypeScope)).toBe(
      "'on' | 'off' | boolean | (string & {})",
    );
  });

  it('a plain enum, and a union of an enum and a number, are not widened', () => {
    const letters: IEnumTypeReference = {
      ...buildEnum(PrimitiveKind.string, ['a']),
      isNullable: false,
    };

    expect(service.renderUnion(buildUnion(letters), renderer, responseTypeScope)).toBe("'a'");
    expect(
      service.renderUnion(
        buildUnion(primitive(PrimitiveKind.integer), letters),
        renderer,
        responseTypeScope,
      ),
    ).toBe("number | 'a'");
  });

  it('writes the variants of any other union in spec order, joined by | and without its own null', () => {
    const union = buildUnion(
      { kind: TypeReferenceKind.model, name: 'TextBlock', isNullable: false, isEmptyObject: false },
      {
        kind: TypeReferenceKind.model,
        name: 'ToolUseBlock',
        isNullable: false,
        isEmptyObject: false,
      },
    );

    expect(service.renderUnion({ ...union, isNullable: true }, renderer, responseTypeScope)).toBe(
      'TextBlock | ToolUseBlock',
    );
    expect(renderer.renderType({ ...union, isNullable: true }, responseTypeScope)).toBe(
      'TextBlock | ToolUseBlock | null',
    );
  });

  it('a nullable variant inside a nullable union writes | null once, at the end', () => {
    const union = buildUnion(
      { kind: TypeReferenceKind.model, name: 'TextBlock', isNullable: true, isEmptyObject: false },
      {
        kind: TypeReferenceKind.model,
        name: 'ToolUseBlock',
        isNullable: false,
        isEmptyObject: false,
      },
    );

    expect(renderer.renderType({ ...union, isNullable: true }, responseTypeScope)).toBe(
      'TextBlock | ToolUseBlock | null',
    );
    expect(renderer.renderType(union, responseTypeScope)).toBe('TextBlock | ToolUseBlock | null');
  });

  it('a widened union with a nullable literal writes | null after (string & {}), once', () => {
    const union = buildUnion(primitive(PrimitiveKind.string), {
      ...buildEnum(PrimitiveKind.string, ['a', 'b']),
      isNullable: true,
    });

    expect(renderer.renderType(union, responseTypeScope)).toBe("'a' | 'b' | (string & {}) | null");
    expect(renderer.renderType({ ...union, isNullable: true }, responseTypeScope)).toBe(
      "'a' | 'b' | (string & {}) | null",
    );
  });
});
