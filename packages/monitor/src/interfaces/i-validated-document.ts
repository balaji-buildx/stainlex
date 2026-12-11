import type { IDiagnostic } from '@stainlex/diagnostics';

/** The outcome of validating one parsed monitor file against its JSON schema. */
export interface IValidatedDocument<TDocument> {
  /** The document narrowed to its type; `null` when the schema refused it. */
  document: TDocument | null;
  /** One diagnostic per schema error, located at the key it concerns. */
  diagnostics: IDiagnostic[];
}
