import type { IFormatter } from '@stainlex/writer-kit';

import type { ClientFileService } from '../services/client-file.service.js';
import type { EndpointTestFileService } from '../services/endpoint-test-file.service.js';
import type { ResourceFileService } from '../services/resource-file.service.js';
import type { RuntimeFilesService } from '../services/runtime-files.service.js';
import type { SourceFileRendererService } from '../services/source-file-renderer.service.js';

/**
 * The services the TypeScript writer runs, one per kind of output file, plus the renderer and the
 * formatter every file passes through.
 *
 * @remarks
 * Grouped because they travel together and the writer's constructor would otherwise pass the
 * parameter cap.
 */
export interface ITypeScriptWriterParts {
  /** Builds `src/client.ts` and `src/index.ts`. */
  clientFileService: ClientFileService;
  /** Builds `tests/api-resources/*.test.ts`. */
  endpointTestFileService: EndpointTestFileService;
  /** Builds `src/resources/*.ts`. */
  resourceFileService: ResourceFileService;
  /** Copies the SDK runtime files. */
  runtimeFilesService: RuntimeFilesService;
  /** Renders the source model to text. */
  sourceFileRendererService: SourceFileRendererService;
  /** Formats every output file. */
  formatter: IFormatter;
}
