import type { DiagnosticCollector } from '@stainlex/diagnostics';

/**
 * What the Go merge of one pick's conflicted Go files runs against (F37, the Go merge in the merge
 * chain): where it runs, and where its diagnostics go.
 */
export interface IGoMergeScope {
  /** The pick's scratch checkout, holding the module, where `go` runs. */
  readonly checkout: string;
  /** The output kind, named on each request and diagnostic. */
  readonly target: string;
  /** Receives the notes of a Go merge that resolved, recorded only once the pick lands. */
  readonly notes: DiagnosticCollector;
  /** The run's collector: receives at once the Warning of a Go merge that did not resolve. */
  readonly collector: DiagnosticCollector;
}
