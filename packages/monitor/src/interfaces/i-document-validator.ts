import type { ErrorObject } from 'ajv';

/**
 * A validator for one kind of document (F48, M16 appendix §A.1): Ajv's own `ValidateFunction` shape, which a
 * validator Ajv compiles at run time and one its standalone code emits at bundle time both have.
 *
 * @remarks
 * Called with the parsed document; it narrows the document to `TDocument` when it matches, and leaves the errors of
 * its last call on `errors`. `unknown` here is parsed input, narrowed by the call itself.
 */
export interface IDocumentValidator<TDocument> {
  /**
   * Validates a parsed document.
   *
   * @param document - the parsed document.
   * @returns whether it matches the schema; `errors` holds why not.
   */
  (document: unknown): document is TDocument;
  /** The errors of the last call; `null` or absent after a match. */
  readonly errors?: readonly ErrorObject[] | null;
}
