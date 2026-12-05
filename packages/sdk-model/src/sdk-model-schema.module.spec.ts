import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it, vi } from 'vitest';

import { TypeReferenceKind } from './enums/type-reference-kind.enum.js';
import type { INestedNamingScope } from './interfaces/i-nested-naming-scope.js';
import type { IObjectTypeReference } from './interfaces/i-object-type-reference.js';
import { createSchemaModelServices } from './sdk-model-schema.module.js';
import { defaultCasing } from './services/type-reference.spec-support.js';

/** An empty inline object: the kind the nested namer names from the wire name it is given. */
const emptyObject: IObjectTypeReference = {
  namingOverrides: [],
  kind: TypeReferenceKind.object,
  properties: [],
  additionalProperties: null,
  isClosed: false,
  composedModels: [],
  unmergedTypes: [],
  objectConstraints: null,
  isNullable: false,
  nestedName: null,
  description: null,
  isEmptyObject: true,
  hasArraySuffix: false,
};

/** A nested naming scope that ignores collisions: none arise for one name. */
const scope: INestedNamingScope = {
  parentNames: ['Root'],
  pathNames: [],
  isComponentRoot: false,
  casing: defaultCasing,
  reservedTypeNames: [],
  reportCollision: (): void => undefined,
};

describe('createSchemaModelServices', () => {
  it('builds one ModelNamingService and shares it with the nested type namer', () => {
    const { yamlSourceService } = createSourcePositionsModule();
    const services = createSchemaModelServices(
      createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
      createConfigModule(yamlSourceService),
    );
    const toPascalCase = vi.spyOn(services.modelNamingService, 'toPascalCase');

    services.nestedTypeNamingService.nameNestedType(emptyObject, 'widget', scope, []);

    expect(toPascalCase).toHaveBeenCalledWith('widget', defaultCasing);
  });
});
