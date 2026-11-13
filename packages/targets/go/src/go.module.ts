import type { ModelNamingService } from '@stainlex/sdk-model';

import type { IGoModule } from './interfaces/i-go-module.js';
import { GoBehaviourWarningService } from './services/go-behaviour-warning.service.js';
import { GoClientFileService } from './services/go-client-file.service.js';
import { GoNamingService } from './services/go-naming.service.js';
import { GoResourceFileService } from './services/go-resource-file.service.js';
import { GoRuntimeFilesService } from './services/go-runtime-files.service.js';
import { GoShapeFinderService } from './services/go-shape-finder.service.js';
import { GoSourceRenderer } from './services/go-source-renderer.service.js';
import { GoSourceService } from './services/go-source.service.js';
import { ModulePathService } from './services/module-path.service.js';
import { SurfaceSelectionService } from './services/surface-selection.service.js';
import { GoTypeService } from './services/go-type.service.js';
import { GoConformanceDriver } from './services/go.conformance-driver.js';
import { GoLanguageProfile } from './services/go.language-profile.js';
import { GoWriter } from './services/go.writer.js';
import { V1ResourceFileService } from './services/v1-resource-file.service.js';
import { V1ServiceFileService } from './services/v1-service-file.service.js';
import { V1StructService } from './services/v1-struct.service.js';
import { V1TypeService } from './services/v1-type.service.js';
import { V1UnionService } from './services/v1-union.service.js';

/**
 * Wires the target-go package (F23, the walking skeleton of M4 task 326, and the v1 types,
 * services and client of M5b tasks 454 and 455): constructs its services and hands the writer and the conformance driver to the composition
 * root.
 *
 * @param modelNamingService - the SDK model's namer, which the Go namer wraps, so Go names and every
 *   other target's agree on casing and singular forms.
 * @returns the Go writer and its conformance driver, sharing one naming, type and source service.
 *   Every service is stateless, so one instance serves the whole run.
 */
export function createGoModule(modelNamingService: ModelNamingService): IGoModule {
  const goNamingService = new GoNamingService(modelNamingService);
  const goTypeService = new GoTypeService();
  const goSourceService = new GoSourceService();
  const modulePathService = new ModulePathService();
  const surfaceSelectionService = new SurfaceSelectionService();
  const goSourceRenderer = new GoSourceRenderer(goSourceService);
  const v1TypeService = new V1TypeService(goNamingService, goTypeService);
  const goWriter = new GoWriter({
    goShapeFinderService: new GoShapeFinderService({
      goTypeService,
      v1TypeService,
      goNamingService,
      modulePathService,
      surfaceSelectionService,
    }),
    modulePathService,
    surfaceSelectionService,
    goBehaviourWarningService: new GoBehaviourWarningService({
      v1TypeService,
      goNamingService,
      surfaceSelectionService,
    }),
    goClientFileService: new GoClientFileService(
      goNamingService,
      goSourceService,
      goSourceRenderer,
    ),
    goResourceFileService: new GoResourceFileService(
      goNamingService,
      goTypeService,
      goSourceService,
    ),
    v1ResourceFileService: createV1ResourceFileService(
      goNamingService,
      v1TypeService,
      goSourceService,
    ),
    goRuntimeFilesService: new GoRuntimeFilesService(goSourceService),
    goLanguageProfile: new GoLanguageProfile(goNamingService, surfaceSelectionService),
  });
  return {
    goWriter,
    goConformanceDriver: new GoConformanceDriver({
      goNamingService,
      goTypeService,
      goSourceService,
      modulePathService,
      surfaceSelectionService,
    }),
  };
}

/**
 * Builds the v1 resource file writer and the services only it uses: the service, struct and union
 * writers (M5b tasks 454 and 455).
 *
 * @param goNamingService - the shared Go namer.
 * @param v1TypeService - the shared v1 type rule.
 * @param goSourceService - the shared source helpers.
 * @returns the writer.
 */
function createV1ResourceFileService(
  goNamingService: GoNamingService,
  v1TypeService: V1TypeService,
  goSourceService: GoSourceService,
): V1ResourceFileService {
  const v1UnionService = new V1UnionService(goSourceService);
  return new V1ResourceFileService({
    goNamingService,
    v1TypeService,
    v1ServiceFileService: new V1ServiceFileService(goNamingService, v1TypeService, goSourceService),
    v1StructService: new V1StructService(
      v1TypeService,
      v1UnionService,
      new GoSourceRenderer(goSourceService),
      goSourceService,
    ),
    v1UnionService,
    goSourceService,
  });
}
