import type { YamlSourceService } from '@stainlex/source-positions';
import { Ajv } from 'ajv';

import type { IOpenapiModule } from './interfaces/i-openapi-module.js';
import type { ISpecCombinerParts } from './interfaces/i-spec-combiner-parts.js';
import { ComponentPlacementService } from './services/component-placement.service.js';
import { InputHashService } from './services/input-hash.service.js';
import { OpenApiNormaliserService } from './services/openapi-normaliser.service.js';
import { OriginMappedPositionIndexService } from './services/origin-mapped-position-index.service.js';
import { ReferenceResolverService } from './services/reference-resolver.service.js';
import { ReferenceTargetService } from './services/reference-target.service.js';
import { SpecBundlerService } from './services/spec-bundler.service.js';
import { SpecCombinerService } from './services/spec-combiner.service.js';
import { SpecDiagnosticService } from './services/spec-diagnostic.service.js';
import { SpecLoaderService } from './services/spec-loader.service.js';
import { SpecParserService } from './services/spec-parser.service.js';
import { SpecPointerService } from './services/spec-pointer.service.js';
import { SpecTopLevelMergeService } from './services/spec-top-level-merge.service.js';
import { SpecValidationService } from './services/spec-validation.service.js';
import { Swagger2PointerMapService } from './services/swagger2-pointer-map.service.js';
import { Swagger2UpgradeService } from './services/swagger2-upgrade.service.js';

/**
 * Wires the openapi package: constructs its services and hands them to the composition root.
 *
 * @param yamlSourceService - the shared YAML parser from `@stainlex/source-positions`.
 * @returns the openapi services. All are stateless, so one instance serves the whole run.
 * @remarks
 * One Ajv instance compiles the schemas once, at wiring time. `allowUnionTypes` lets the schemas
 * say `type: ['string', 'array']`, which OpenAPI's `type` and `additionalProperties` need.
 * `allErrors` is on so a structurally invalid spec reports every problem in one pass, as one
 * `OAS/NotValid` each (F4 collects rather than stops).
 */
export function createOpenapiModule(yamlSourceService: YamlSourceService): IOpenapiModule {
  const ajv = new Ajv({ allowUnionTypes: true, allErrors: true });
  const specPointerService = new SpecPointerService();
  const specDiagnosticService = new SpecDiagnosticService();
  const specParserService = new SpecParserService(
    yamlSourceService,
    specPointerService,
    specDiagnosticService,
  );
  const specValidationService = new SpecValidationService(
    ajv,
    specDiagnosticService,
    specPointerService,
  );
  const referenceTargetService = new ReferenceTargetService(
    specParserService,
    specPointerService,
    specDiagnosticService,
  );
  const componentPlacementService = new ComponentPlacementService(
    specPointerService,
    specDiagnosticService,
  );
  const originMappedPositionIndexService = new OriginMappedPositionIndexService();
  return {
    specLoaderService: new SpecLoaderService({
      specParserService,
      specValidationService,
      specBundlerService: new SpecBundlerService(
        referenceTargetService,
        componentPlacementService,
        specPointerService,
      ),
      swagger2UpgradeService: createSwagger2UpgradeService(
        specPointerService,
        specDiagnosticService,
        referenceTargetService,
      ),
      specCombinerService: createSpecCombinerService({
        specPointerService,
        specDiagnosticService,
        componentPlacementService,
        referenceTargetService,
        originMappedPositionIndexService,
      }),
      originMappedPositionIndexService,
      openApiNormaliserService: new OpenApiNormaliserService(),
      specDiagnosticService,
    }),
    referenceResolverService: new ReferenceResolverService(
      ajv,
      specPointerService,
      specDiagnosticService,
    ),
    inputHashService: new InputHashService(),
    specPointerService,
  };
}

/**
 * Wires the Swagger 2 upgrade, which is the one stage that needs a service of its own beside the
 * ones the loader shares.
 */
function createSwagger2UpgradeService(
  specPointerService: SpecPointerService,
  specDiagnosticService: SpecDiagnosticService,
  referenceTargetService: ReferenceTargetService,
): Swagger2UpgradeService {
  return new Swagger2UpgradeService(
    new Swagger2PointerMapService(specPointerService),
    specDiagnosticService,
    specPointerService,
    referenceTargetService,
  );
}

/**
 * Wires the combiner and the top-level merge it runs.
 *
 * @param parts - the combiner's services other than the merge, which is built here.
 * @returns the combiner.
 */
function createSpecCombinerService(
  parts: Omit<ISpecCombinerParts, 'specTopLevelMergeService'>,
): SpecCombinerService {
  const {
    specPointerService,
    specDiagnosticService,
    componentPlacementService,
    referenceTargetService,
  } = parts;
  return new SpecCombinerService({
    ...parts,
    specTopLevelMergeService: new SpecTopLevelMergeService(
      specPointerService,
      specDiagnosticService,
      componentPlacementService,
      referenceTargetService,
    ),
  });
}
