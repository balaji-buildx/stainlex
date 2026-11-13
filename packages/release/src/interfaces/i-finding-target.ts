import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

/** Where a `Release/*` finding about one JSON file is raised. */
export interface IFindingTarget {
  /** The file's path, as named in the finding. */
  readonly file: string;
  /** The file parsed with its source positions, so a finding can point at the line and column of a key. */
  readonly source: IParsedYaml;
  /** Receives the finding. */
  readonly collector: DiagnosticCollector;
}
