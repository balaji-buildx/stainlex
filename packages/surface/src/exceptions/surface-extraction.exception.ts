import { DomainException } from '@stainlex/diagnostics';

/**
 * The surface extractor cannot read an SDK's public surface: the entry file is missing or is not a
 * module, or one of the SDK's own relative imports does not resolve. Extraction stops rather than
 * return a model in which the unresolved names would silently read as `any`.
 *
 * @remarks
 * Exit `1`, because it is a failed step the user can act on (an SDK directory with no entry, a broken
 * import in the SDK), not a stainlex fault. It is reported as the diagnostic `Breaking/SurfaceUnreadable`
 * (`diagnosticCode`), so a caller that collects diagnostics raises that code with this message.
 */
export class SurfaceExtractionException extends DomainException {
  readonly code = 'surfaceExtractionFailed';

  readonly exitCode = 1;

  /** The catalogue code this failure is reported as. */
  readonly diagnosticCode = 'Breaking/SurfaceUnreadable';

  /**
   * @param message - what could not be read, naming the file.
   * @param reportedPaths - the absolute paths the message names, exactly as written in it.
   */
  constructor(message: string, reportedPaths: readonly string[] = []) {
    super(message, reportedPaths);
  }
}
