import type { DiagnosticCollector } from '@stainlex/diagnostics';

/** Where a `Release/*` finding about one JSON file is raised. */
export interface IFindingTarget {
  /** The file's path, as named in the finding. */
  readonly file: string;
  /** The file's content, so a finding can point at the line and column of a key. */
  readonly text: string;
  /** Receives the finding. */
  readonly collector: DiagnosticCollector;
}
