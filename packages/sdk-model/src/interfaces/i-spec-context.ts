import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * The resolved inputs that following a `$ref` needs.
 */
export interface ISpecContext {
  /** The spec every `$ref` is resolved in. */
  spec: ISpecDocument;
  /** Receives `OAS/ReferenceNotFound` for a reference that resolves to nothing. */
  collector: DiagnosticCollector;
  /**
   * The schema findings this build has raised, as `"<code> <pointer>"`, so each is raised once.
   *
   * @remarks
   * The one piece of mutable state a build shares: created empty per build, a lookup only, never
   * iterated, so it cannot reach the output (P3).
   */
  reportedSchemaFindings: Set<string>;
}
