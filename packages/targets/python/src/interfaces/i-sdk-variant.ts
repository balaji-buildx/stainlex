/** A conformance SDK a test writes, with the pytest file that runs against it. */
export interface ISdkVariant {
  /** The SDK's fixture name. */
  variantName: string;
  /** The pytest file. */
  testFileName: string;
}
