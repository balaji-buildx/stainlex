import { createConfigModule } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';

import { defaultInitialisms } from '../constants/default-initialisms.constant.js';
import type { ICasingModel } from '../interfaces/i-casing-model.js';

import { EnumModelService } from './enum-model.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { NormalizerService } from './normalizer.service.js';
import { ObjectConstraintService } from './object-constraint.service.js';
import { ObjectModelService } from './object-model.service.js';
import { PrimitiveModelService } from './primitive-model.service.js';
import { NamingOverrideExtensionService } from './naming-override-extension.service.js';
import { PropertyExtensionService } from './property-extension.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { SchemaReferenceWalkService } from './schema-reference-walk.service.js';
import { SchemaExtensionService } from './schema-extension.service.js';
import { TargetAttributeService } from './target-attribute.service.js';
import { TypeReferenceService } from './type-reference.service.js';
import { UnionModelService } from './union-model.service.js';
import { UploadSchemaWalkService } from './upload-schema-walk.service.js';

/**
 * Builds the upload schema walk with its real collaborators, as the schema module wires it, for the
 * specs that build a `MediaTypeChoiceService` or a type reference service.
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @returns the service.
 */
export function createUploadSchemaWalkService(
  openapiModule: IOpenapiModule,
): UploadSchemaWalkService {
  const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
  return new UploadSchemaWalkService(
    new SchemaReferenceWalkService(
      openapiModule.referenceResolverService,
      schemaDiagnosticService,
      openapiModule.specPointerService,
    ),
    schemaDiagnosticService,
    openapiModule.specPointerService,
  );
}

/**
 * Builds a type reference service with its real collaborators, wired as the module wires them, for
 * the specs that test a service built on it.
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @returns the service.
 */
export function createTypeReferenceService(openapiModule: IOpenapiModule): TypeReferenceService {
  const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
  const modelNamingService = new ModelNamingService();
  const namingOverrideExtensionService = new NamingOverrideExtensionService(
    schemaDiagnosticService,
  );
  const schemaExtensionService = new SchemaExtensionService(
    schemaDiagnosticService,
    new TargetAttributeService(),
    namingOverrideExtensionService,
    openapiModule.referenceResolverService,
  );
  const objectConstraintService = new ObjectConstraintService(
    openapiModule.referenceResolverService,
  );
  const unionModelService = new UnionModelService(
    modelNamingService,
    schemaDiagnosticService,
    schemaExtensionService,
    namingOverrideExtensionService,
  );
  const normalizerService = new NormalizerService({
    editionService: createConfigModule(createSourcePositionsModule().yamlSourceService)
      .editionService,
    specPointerService: openapiModule.specPointerService,
    referenceResolverService: openapiModule.referenceResolverService,
    schemaDiagnosticService,
    namingOverrideExtensionService,
    modelNamingService,
    unionModelService,
  });
  return new TypeReferenceService({
    referenceResolverService: openapiModule.referenceResolverService,
    schemaReferenceWalkService: new SchemaReferenceWalkService(
      openapiModule.referenceResolverService,
      schemaDiagnosticService,
      openapiModule.specPointerService,
    ),
    uploadSchemaWalkService: createUploadSchemaWalkService(openapiModule),
    schemaDiagnosticService,
    schemaExtensionService,
    namingOverrideExtensionService,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    unionModelService,
    objectModelService: new ObjectModelService(
      schemaDiagnosticService,
      normalizerService,
      new PropertyExtensionService(schemaDiagnosticService, schemaExtensionService),
      objectConstraintService,
    ),
    normalizerService,
    primitiveModelService: new PrimitiveModelService(schemaDiagnosticService),
    objectConstraintService,
  });
}

/** The casing of a config with no `custom_casings`: the default initialisms and no overrides. */
export const defaultCasing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };
