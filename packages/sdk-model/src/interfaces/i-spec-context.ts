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
}
