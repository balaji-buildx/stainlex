import type { FailureClass } from '../enums/failure-class.enum.js';

/**
 * Why one check failed, and what to run next (F48, appendix D.2, design §12).
 */
export interface ICheckExplanation {
  /** The check's name. */
  check: string;
  /** The likely cause, by fixed rules. */
  failureClass: FailureClass;
  /** What failed, in one line. */
  summary: string;
  /** The report lines that show it. */
  evidence: string[];
  /** The command to run next. */
  nextCommand: string;
}
