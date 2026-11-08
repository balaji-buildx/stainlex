import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { ResourceMethodService } from '../services/resource-method.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';

/**
 * The writers the client class collaborates with, one per part of the client it does not write
 * itself.
 *
 * @remarks
 * Grouped because they travel together and the client class's constructor would otherwise pass the
 * parameter cap.
 */
export interface IClientClassParts {
  /** Lists the resources and client methods the SDK writes. */
  resourceLayoutService: ResourceLayoutService;
  /** Writes the client's own methods (`$client`, F6). */
  resourceMethodService: ResourceMethodService;
  /** Renders the constructor's doc comment. */
  sourceFileRendererService: SourceFileRendererService;
}
