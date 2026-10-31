import type { ComponentPlacementService } from '../services/component-placement.service.js';
import type { OriginMappedPositionIndexService } from '../services/origin-mapped-position-index.service.js';
import type { ReferenceTargetService } from '../services/reference-target.service.js';
import type { SpecTopLevelMergeService } from '../services/spec-top-level-merge.service.js';
import type { SpecDiagnosticService } from '../services/spec-diagnostic.service.js';
import type { SpecPointerService } from '../services/spec-pointer.service.js';

/**
 * The services the spec combiner runs.
 *
 * @remarks
 * Grouped because they travel together and the combiner's constructor would otherwise pass the
 * parameter cap.
 */
export interface ISpecCombinerParts {
  /** Writes JSON pointers. */
  specPointerService: SpecPointerService;
  /** Records the duplicate operations and the conflicting keys. */
  specDiagnosticService: SpecDiagnosticService;
  /** Records conflicting components and names locations. */
  componentPlacementService: ComponentPlacementService;
  /** Merges the top-level keys that are not path items or components. */
  specTopLevelMergeService: SpecTopLevelMergeService;
  /** Names a file by identity. */
  referenceTargetService: ReferenceTargetService;
  /** Maps a pointer to the file and line it was read from. */
  originMappedPositionIndexService: OriginMappedPositionIndexService;
}
