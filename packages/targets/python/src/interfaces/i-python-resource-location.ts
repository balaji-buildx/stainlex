import type { IWrittenResource } from '@stainlex/writer-kit';

/**
 * A resource the Python writer writes, with what only Python's layout says about it: the module its
 * classes go in, the `types/` package its methods' types go in, and its written sub-resources.
 */
export interface IPythonResourceLocation extends IWrittenResource {
  /**
   * The module of its classes, as segments from the package root: `resources`, `embeddings` for a
   * resource without written sub-resources, and `resources`, `classifications`, `classifications`
   * for one with them (`I resources/classifications/classifications.py@12b6674`).
   */
  modulePath: readonly string[];
  /**
   * The package its methods' params and response types go in, as segments from the package root:
   * `types` for a top-level resource (`I types/embedding_create_params.py@12b6674`).
   */
  typesDirectory: readonly string[];
  /** Its written sub-resources, in config order. */
  subresources: readonly IPythonResourceLocation[];
}
