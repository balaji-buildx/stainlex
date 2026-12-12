/**
 * Where in a Runscope export a mapper is working: the identity every `IImportItem` it raises carries.
 */
export interface IImportSite {
  /** The test the value belongs to. */
  testName: string;
  /** The step the value belongs to; `null` outside a step. */
  stepIndex: number | null;
  /** The RFC 6901 JSON Pointer to the value being mapped. */
  sourcePath: string;
}
