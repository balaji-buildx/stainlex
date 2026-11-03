import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/** One finding about a config key, before it is located and raised (F13's scheme checks). */
export interface IConfigFinding {
  /** A catalogued code, for example `Pagination/DuplicatePurpose`. */
  code: string;
  /** One of the code's allowed severities. */
  severity: DiagnosticSeverity;
  /** What is wrong, in a sentence. */
  message: string;
  /** The tokens of the config key it is about, for example `['pagination', '[0]', 'name']`. */
  keyTokens: readonly string[];
  /** How to fix it, or `null` when there is nothing useful to say. */
  fix: string | null;
}
