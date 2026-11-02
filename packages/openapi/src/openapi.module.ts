import type { YamlSourceService } from '@stainlex/source-positions';
import { Ajv } from 'ajv';

import type { IOpenapiModule } from './interfaces/i-openapi-module.js';
import type { ISpecCombinerParts } from './interfaces/i-spec-combiner-parts.js';
import type { IRemoteDocumentFetcher } from './ports/remote-document-fetcher.port.js';
import { ComponentPlacementService } from './services/component-placement.service.js';
import { InputHashService } from './services/input-hash.service.js';
import { OpenApiNormaliserService } from './services/openapi-normaliser.service.js';
import { OriginMappedPositionIndexService } from './services/origin-mapped-position-index.service.js';
import { ReferenceBoundaryService } from './services/reference-boundary.service.js';
import { ReferenceResolverService } from './services/reference-resolver.service.js';
import { ReferenceTargetService } from './services/reference-target.service.js';
import { SpecBundlerService } from './services/spec-bundler.service.js';
import { SpecCombinerService } from './services/spec-combiner.service.js';
import { SpecConstructReportService } from './services/spec-construct-report.service.js';
import { SpecDiagnosticService } from './services/spec-diagnostic.service.js';
import { SpecLoaderService } from './services/spec-loader.service.js';
import { SpecParserService } from './services/spec-parser.service.js';
import { SpecPointerService } from './services/spec-pointer.service.js';
import { SpecTopLevelMergeService } from './services/spec-top-level-merge.service.js';
import { SpecTransformService } from './services/spec-transform.service.js';
import { SpecValidationService } from './services/spec-validation.service.js';
import { Swagger2PointerMapService } from './services/swagger2-pointer-map.service.js';
import { Swagger2UpgradeService } from './services/swagger2-upgrade.service.js';
import { TransformCommandService } from './services/transform-command.service.js';
import { TransformEditService } from './services/transform-edit.service.js';
import { TransformTargetService } from './services/transform-target.service.js';

/**
 * Wires the openapi package: constructs its services and hands them to the composition root.
 *
 * @param yamlSourceService - the shared YAML parser from `@stainlex/source-positions`.
 * @param remoteDocumentFetcher - fetches remote `$ref` documents under `--allow-remote-refs`.
 *   The core composition root binds `NodeRemoteDocumentFetcher` with Node's default roots; a test
 *   passes a fake, or the real adapter where no load allows remote refs, so it never touches the
 *   network.
 * @returns the openapi services. All are stateless, so one instance serves the whole run: what a
 *   load fetches lives in that load alone.
 * @remarks
 * One Ajv instance compiles the schemas once, at wiring time. `allowUnionTypes` lets the schemas
 * say `type: ['string', 'array']`, which OpenAPI's `type` and `additionalProperties` need.
 * `allErrors` is on so a structurally invalid spec reports every problem in one pass, as one
 * `OAS/NotValid` each (F4 collects rather than stops).
 */
export function createOpenapiModule(
  yamlSourceService: YamlSourceService,
  remoteDocumentFetcher: IRemoteDocumentFetcher,
): IOpenapiModule {
  const ajv = new Ajv({ allowUnionTypes: true, allErrors: true });
  const specPointerService = new SpecPointerService();
  const specDiagnosticService = new SpecDiagnosticService();
  const specParserService = new SpecParserService(
    yamlSourceService,
    specPointerService,
    specDiagnosticService,
  );
  const referenceBoundaryService = new ReferenceBoundaryService();
  const referenceTargetService = new ReferenceTargetService({
    specParserService,
    specPointerService,
    specDiagnosticService,
    remoteDocumentFetcher,
    referenceBoundaryService,
  });
  const referenceResolverService = new ReferenceResolverService(
    ajv,
    specPointerService,
    specDiagnosticService,
  );
  const stageParts = createStageParts(
    specPointerService,
    specDiagnosticService,
    referenceTargetService,
  );
  return {
    specLoaderService: new SpecLoaderService({
      specParserService,
      specValidationService: new SpecValidationService(
        ajv,
        specDiagnosticService,
        specPointerService,
      ),
      specBundlerService: createSpecBundlerService(stageParts, referenceBoundaryService),
      swagger2UpgradeService: createSwagger2UpgradeService(stageParts),
      specCombinerService: createSpecCombinerService(stageParts),
      specTransformService: createSpecTransformService(stageParts),
      originMappedPositionIndexService: stageParts.originMappedPositionIndexService,
      openApiNormaliserService: new OpenApiNormaliserService(referenceResolverService),
      specConstructReportService: new SpecConstructReportService(
        specDiagnosticService,
        specPointerService,
      ),
      specDiagnosticService,
    }),
    referenceResolverService,
    inputHashService: new InputHashService(),
    specPointerService,
    transformTargetService: new TransformTargetService(specPointerService),
  };
}

/**
 * Wires the services the loader's stages share.
 *
 * @param specPointerService - writes JSON pointers.
 * @param specDiagnosticService - records the findings.
 * @param referenceTargetService - reads referenced files and names a file by identity.
 * @returns the shared stage services.
 */
function createStageParts(
  specPointerService: SpecPointerService,
  specDiagnosticService: SpecDiagnosticService,
  referenceTargetService: ReferenceTargetService,
): Omit<ISpecCombinerParts, 'specTopLevelMergeService'> {
  return {
    specPointerService,
    specDiagnosticService,
    componentPlacementService: new ComponentPlacementService(
      specPointerService,
      specDiagnosticService,
    ),
    referenceTargetService,
    originMappedPositionIndexService: new OriginMappedPositionIndexService(),
  };
}

/**
 * Wires the bundler, which the loader runs for each root.
 *
 * @param parts - the services the loader's stages share; the bundler uses the reference-target,
 *   component-placement and pointer services.
 * @param referenceBoundaryService - confines each root's local references (D51).
 * @returns the bundler.
 */
function createSpecBundlerService(
  parts: Omit<ISpecCombinerParts, 'specTopLevelMergeService'>,
  referenceBoundaryService: ReferenceBoundaryService,
): SpecBundlerService {
  const { referenceTargetService, componentPlacementService, specPointerService } = parts;
  return new SpecBundlerService(
    referenceTargetService,
    componentPlacementService,
    specPointerService,
    referenceBoundaryService,
  );
}

/**
 * Wires the Swagger 2 upgrade, which is the one stage that needs a service of its own beside the
 * ones the loader shares.
 *
 * @param parts - the services the loader's stages share; the upgrade uses the pointer, diagnostic
 *   and reference-target services.
 * @returns the upgrade.
 */
function createSwagger2UpgradeService(
  parts: Omit<ISpecCombinerParts, 'specTopLevelMergeService'>,
): Swagger2UpgradeService {
  const { specPointerService, specDiagnosticService, referenceTargetService } = parts;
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

/**
 * Wires the transform stage, which the loader runs on the combined document before validation.
 *
 * @param parts - the services the loader's stages share; the transforms use the pointer service
 *   and the origin mapper, which keeps every moved node pointing at its source line.
 * @returns the transform stage.
 */
function createSpecTransformService(
  parts: Omit<ISpecCombinerParts, 'specTopLevelMergeService'>,
): SpecTransformService {
  const { specPointerService, originMappedPositionIndexService } = parts;
  return new SpecTransformService(
    new TransformCommandService(
      new TransformTargetService(specPointerService),
      new TransformEditService(specPointerService, originMappedPositionIndexService),
      specPointerService,
    ),
  );
}
