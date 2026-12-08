import { nodeTargetSynonyms } from '@stainlex/config';
import type {
  IBreakingChangeAcknowledgement,
  ReleaseBreakDetectionService,
} from '@stainlex/release';
import type { ISurfaceReader } from '@stainlex/surface';

import type { IReleaseBreakFinder } from '../interfaces/i-release-break-finder.js';
import type { IReleaseBreakScope } from '../interfaces/i-release-break-scope.js';

/**
 * Finds a release's breaks, for the release PR and `release status`, with task 578's
 * `ReleaseBreakDetectionService`: the surface at the
 * manifest version's tag against `next`, read by the target's surface reader (F41, F38).
 *
 * @remarks
 * The reader is the one whose `target` is the config's target name, `node` read as `typescript`
 * (its synonym). A target with no reader gets `null`, so release mode raises
 * `Breaking/DetectionNotRun` for it rather than reporting no breaks.
 */
export class ReleaseBreakFinderService implements IReleaseBreakFinder {
  /**
   * @param detection - diffs the two surfaces and acknowledges each break by the ignore rules.
   * @param readers - one surface reader per target that has one.
   */
  constructor(
    private readonly detection: ReleaseBreakDetectionService,
    private readonly readers: readonly ISurfaceReader[],
  ) {}

  /** @inheritdoc */
  async findBreaks(
    scope: IReleaseBreakScope,
  ): Promise<readonly IBreakingChangeAcknowledgement[] | null> {
    const { repositoryPath, baseRevision, headRevision, targetName, suppressionRules } = scope;
    const readerTarget = nodeTargetSynonyms[targetName] ?? targetName;
    const reader = this.readers.find((candidate) => candidate.target === readerTarget);
    if (reader === undefined) {
      return null;
    }
    return this.detection.detectBreaks({
      repositoryPath,
      baseRevision,
      headRevision,
      reader,
      suppressionRules,
    });
  }
}
