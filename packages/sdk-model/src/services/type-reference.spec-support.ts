import type { IOpenapiModule } from '@stainlex/openapi';

import { defaultInitialisms } from '../constants/default-initialisms.constant.js';
import type { ICasingModel } from '../interfaces/i-casing-model.js';

import { EnumModelService } from './enum-model.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { ObjectModelService } from './object-model.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { TypeReferenceService } from './type-reference.service.js';
import { UnionModelService } from './union-model.service.js';

/**
 * Builds a type reference service with its real collaborators, wired as the module wires them, for
 * the specs that test a service built on it.
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @returns the service.
 */
export function createTypeReferenceService(openapiModule: IOpenapiModule): TypeReferenceService {
  const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
  return new TypeReferenceService({
    referenceResolverService: openapiModule.referenceResolverService,
    specPointerService: openapiModule.specPointerService,
    schemaDiagnosticService,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    unionModelService: new UnionModelService(new ModelNamingService(), schemaDiagnosticService),
    objectModelService: new ObjectModelService(schemaDiagnosticService),
  });
}

/** The casing of a config with no `custom_casings`: the default initialisms and no overrides. */
export const defaultCasing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };
