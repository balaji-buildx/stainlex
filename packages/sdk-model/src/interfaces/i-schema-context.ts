import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * The resolved inputs that turning a spec schema into a type reference needs.
 */
export interface ISchemaContext {
  /** The spec every `$ref` is resolved in. */
  spec: ISpecDocument;
  /** Receives `OAS/ReferenceNotFound` for a reference that resolves to nothing. */
  collector: DiagnosticCollector;
  /**
   * The declared models' type names, keyed by canonical reference (`#/components/schemas/Account`).
   *
   * @remarks
   * A lookup only, never iterated, so its insertion order cannot reach the output (P3).
   */
  modelNamesByReference: ReadonlyMap<string, string>;
}
