import type { IRemoteDocumentFetcher } from '../ports/remote-document-fetcher.port.js';
import type { ReferenceBoundaryService } from '../services/reference-boundary.service.js';
import type { SpecDiagnosticService } from '../services/spec-diagnostic.service.js';
import type { SpecParserService } from '../services/spec-parser.service.js';
import type { SpecPointerService } from '../services/spec-pointer.service.js';

/**
 * The services the reference-target service runs.
 *
 * @remarks
 * Grouped because they travel together and the service's constructor would otherwise pass the
 * parameter cap.
 */
export interface IReferenceTargetParts {
  /** Parses each referenced file and indexes its positions. */
  specParserService: SpecParserService;
  /** Writes and parses JSON pointers and locates nodes. */
  specPointerService: SpecPointerService;
  /** Records the findings. */
  specDiagnosticService: SpecDiagnosticService;
  /** Fetches a remote document, under `--allow-remote-refs` only. */
  remoteDocumentFetcher: IRemoteDocumentFetcher;
  /** Names a local file by identity and keeps a local `$ref` inside its boundary (D51). */
  referenceBoundaryService: ReferenceBoundaryService;
}
