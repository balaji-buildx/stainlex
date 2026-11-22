/** The scratch repositories of the success criterion 7 dry run (M6 task 597). */
export interface IC7Repositories {
  /** The API repository's checkout, on `main`, with the spec change on the `spec-change` branch. */
  readonly apiPath: string;
  /** The bare SDK remote, holding `main` at the v1.2.3 release, `generated` and `next`. */
  readonly sdkRemotePath: string;
  /** The `stainless.yml` the release workflow's second checkout holds, naming the SDK repository. */
  readonly configPath: string;
}
