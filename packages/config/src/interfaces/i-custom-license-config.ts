/**
 * The object form of `settings.license`: a licence that is neither Apache-2.0 nor MIT (F34).
 *
 * @remarks
 * The same three keys the config schema declares: `name`, `contents` and `extension`.
 */
export interface ICustomLicenseConfig {
  /** The SPDX identifier of the licence, which `package.json`'s `license` repeats. */
  readonly name: string;
  /** The full licence text, written to `LICENSE<extension>`. */
  readonly contents: string;
  /** The file extension of the generated licence file, such as `.md`. */
  readonly extension: string;
}
