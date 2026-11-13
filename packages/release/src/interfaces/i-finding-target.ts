import type { DiagnosticCollector } from '@stainlex/diagnostics';

/** Where a `Release/*` finding about one file is raised: the file's path and the run's collector. */
export interface IFindingTarget {
  /** The file's path, as named in the finding. */
  readonly file: string;
  /** Receives the finding. */
  readonly collector: DiagnosticCollector;
}
