import {
  ModelNamingService,
  PrimitiveKind,
  TypeReferenceKind,
  type IModelDefinition,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type IPropertyModel,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { TypePosition } from '../enums/type-position.enum.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import { ComposedTypeService } from './composed-type.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
import { TypeDeclarationService } from './type-declaration.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const indexSignatureService = new IndexSignatureService();
const typePositionService = new TypePositionService();
const scope = typePositionService.buildScope(TypePosition.response, []);
const renderer = new TypeDeclarationService({
  typeScriptNamingService: new TypeScriptNamingService(new ModelNamingService()),
  nestedTypeDeclarationService: new NestedTypeDeclarationService(new SourceFileRendererService()),
  literalTypeService: new LiteralTypeService(),
  composedTypeService: new ComposedTypeService(typePositionService),
  indexSignatureService,
  typePositionService,
});
const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};
const integer: IPrimitiveTypeReference = { ...text, primitive: PrimitiveKind.integer };
const unknownType: IPrimitiveTypeReference = { ...text, primitive: PrimitiveKind.unknown };
const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  isEmptyObject: false,
  properties: [],
  additionalProperties: null,
  composedModels: [],
  unmergedTypes: [],
  isNullable: false,
  nestedName: null,
};

/** Builds a property of the given type, required unless `isRequired` is `false`. */
function buildProperty(
  wireName: string,
  type: IPropertyModel['type'],
  isRequired: boolean,
): IPropertyModel {
  return {
    wireName,
    type,
    isRequired,
    description: null,
    specPointer: '',
    paginationPurpose: null,
    terraform: null,
  };
}

/** Builds the signature of an object with the given properties beside string extras. */
function buildSignatureCode(
  properties: readonly IPropertyModel[],
  additionalProperties: IObjectTypeReference['additionalProperties'] = text,
): string | undefined {
  return indexSignatureService.buildIndexSignature(
    { ...emptyObject, properties, additionalProperties },
    scope,
    renderer,
  )?.code;
}

describe('IndexSignatureService', () => {
  it('widens string extras over an optional string to string | undefined', () => {
    expect(buildSignatureCode([buildProperty('source', text, false)])).toBe(
      '[k: string]: string | undefined;',
    );
  });

  it('widens string extras over a number property to string | number', () => {
    expect(buildSignatureCode([buildProperty('count', integer, true)])).toBe(
      '[k: string]: string | number;',
    );
  });

  it('adds null for a nullable property, without repeating the type the extras cover', () => {
    expect(buildSignatureCode([buildProperty('label', { ...text, isNullable: true }, true)])).toBe(
      '[k: string]: string | null;',
    );
  });

  it('writes unknown for extras of any type, and for any property beside unknown extras', () => {
    expect(buildSignatureCode([buildProperty('count', integer, false)], unknownType)).toBe(
      '[k: string]: unknown;',
    );
    expect(buildSignatureCode([buildProperty('anything', unknownType, true)])).toBe(
      '[k: string]: unknown;',
    );
  });

  it('writes unknown beside a composed model, whose inherited properties are not listed', () => {
    const composed = {
      ...emptyObject,
      additionalProperties: text,
      composedModels: [{ kind: TypeReferenceKind.model as const, name: 'Base', isNullable: false }],
    };

    expect(indexSignatureService.buildIndexSignature(composed, scope, renderer)?.code).toBe(
      '[k: string]: unknown;',
    );
  });

  it('writes no signature without extras, which is additionalProperties: false or absent', () => {
    expect(
      indexSignatureService.buildIndexSignature(
        { ...emptyObject, properties: [buildProperty('count', integer, true)] },
        scope,
        renderer,
      ),
    ).toBeNull();
  });

  it('calls only an object with extras and nothing else a map', () => {
    expect(indexSignatureService.isMap({ ...emptyObject, additionalProperties: text })).toBe(true);
    expect(
      indexSignatureService.isMap({
        ...emptyObject,
        properties: [buildProperty('id', text, true)],
        additionalProperties: text,
      }),
    ).toBe(false);
    expect(indexSignatureService.isMap(emptyObject)).toBe(false);
  });

  it('declares a map model as an interface with one index signature', () => {
    const model: IModelDefinition = {
      name: 'Tags',
      specPointer: '',
      resourceName: 'things',
      properties: [],
      additionalProperties: text,
      composedModels: [],
      unmergedTypes: [],
      nonObjectType: null,
      description: null,
      aliasOf: null,
      deprecation: null,
      paramsModelName: null,
      excludedTargets: [],
      isForced: false,
      hasArraySuffix: false,
      keepsGoParamsName: false,
      namingOverrides: [],
    };

    expect(renderer.buildModelDeclaration(model, scope)).toMatchObject({
      kind: TypeScriptDeclarationKind.interface,
      name: 'Tags',
      members: [{ docComment: null, code: '[k: string]: string;' }],
    });
  });

  it('writes an inline object as its properties then the signature, a pure map as Record', () => {
    const properties = [buildProperty('source', text, false)];

    expect(
      renderer.renderType({ ...emptyObject, properties, additionalProperties: text }, scope),
    ).toBe('{ source?: string; [k: string]: string | undefined; }');
    expect(renderer.renderType({ ...emptyObject, additionalProperties: text }, scope)).toBe(
      'Record<string, string>',
    );
  });
});
