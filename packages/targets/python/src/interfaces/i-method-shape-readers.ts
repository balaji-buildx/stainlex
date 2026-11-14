import type { ResourcePagePartsService } from '../services/resource-page-parts.service.js';
import type { ResourceStreamPartsService } from '../services/resource-stream-parts.service.js';
import type { UploadBodyService } from '../services/upload-body.service.js';

/**
 * The readers `ResourceMethodPartsService` hands a method's special shapes to: its stream, its body
 * that is not JSON, and its page.
 */
export interface IMethodShapeReaders {
  /** Reads the stream a param switches on. */
  resourceStreamPartsService: ResourceStreamPartsService;
  /** Reads a body that is not JSON, and a binary or text response. */
  uploadBodyService: UploadBodyService;
  /** Reads the page a paginated method returns. */
  resourcePagePartsService: ResourcePagePartsService;
}
