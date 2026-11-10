import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { ResourceNamespaceService } from '../services/resource-namespace.service.js';
import type { ResourceTypeDeclarationService } from '../services/resource-type-declaration.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';
import type { TypePositionService } from '../services/type-position.service.js';

/**
 * The services the resource index writer runs.
 *
 * @remarks
 * Grouped because they travel together and the writer's constructor would otherwise pass the
 * parameter cap.
 */
export interface IResourceIndexFileParts {
  /** Says what is written and where, and writes import specifiers. */
  resourceLayoutService: ResourceLayoutService;
  /** Names the types each resource's methods declare. */
  resourceTypeDeclarationService: ResourceTypeDeclarationService;
  /** Describes the re-export statements. */
  sourceFileRendererService: SourceFileRendererService;
  /** Names the types each resource's file exports, which the index files re-export. */
  resourceNamespaceService: ResourceNamespaceService;
  /** Names each model's Param form, re-exported beside the model (TS-2, OD-64). */
  typePositionService: TypePositionService;
}
