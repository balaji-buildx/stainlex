import type { DiagnosticCollector } from '@stainlex/diagnostics';

/**
 * What `AdoptionLayoutService` detects the layout of.
 */
export interface IAdoptionLayoutRequest {
  /**
   * The repository to read: a clone or a bare mirror. Only git's object and ref stores are read; the
   * repository is never written and nothing is fetched.
   */
  repositoryPath: string;
  /** Receives the refusals. */
  collector: DiagnosticCollector;
}
