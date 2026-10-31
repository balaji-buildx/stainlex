import type { Milestone } from '../enums/milestone.enum.js';
import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';

/**
 * What every parity case declares (parity gate plan §3).
 */
export interface IParityCaseBase {
  /** A stable name, for example `wire.models.retrieve.retry-429`. */
  id: string;
  /** What the case checks. */
  kind: ParityCaseKind;
  /** The milestone at which it must pass. Before then it runs as an expected failure. */
  dueAt: Milestone;
  /**
   * Whether only the real Stainless config could make it pass, for example the `x-api-key` header.
   * Such a case never counts against any milestone, so it is skipped and listed.
   */
  needsRealConfig: boolean;
}
