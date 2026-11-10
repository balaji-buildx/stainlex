/**
 * The surface extractor cannot read an SDK's public surface: the entry file is missing or is not a
 * module, or one of the SDK's own relative imports does not resolve. Extraction stops rather than
 * return a model in which the unresolved names would silently read as `any`.
 */
export class SurfaceExtractionException extends Error {
  /**
   * @param message - what could not be read, naming the file.
   */
  constructor(message: string) {
    super(message);
    this.name = 'SurfaceExtractionException';
  }
}
