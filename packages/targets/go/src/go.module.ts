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

/**
 * Wires the target-go package (F23, the walking skeleton of M4 task 326, writing the v2 surface):
 * constructs its services and hands the writer and the conformance driver to the composition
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
  const goWriter = new GoWriter({
    goShapeFinderService: new GoShapeFinderService(
      goTypeService,
      goNamingService,
      modulePathService,
      surfaceSelectionService,
    ),
    modulePathService,
    surfaceSelectionService,
    goBehaviourWarningService: new GoBehaviourWarningService(),
    goClientFileService: new GoClientFileService(
      goNamingService,
      goSourceService,
      new GoSourceRenderer(goSourceService),
    ),
    goResourceFileService: new GoResourceFileService(
      goNamingService,
      goTypeService,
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
