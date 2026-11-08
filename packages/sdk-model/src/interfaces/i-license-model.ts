/**
 * The licence of a generated SDK, from `settings.license` (F34).
 *
 * @remarks
 * A built-in licence, `Apache-2.0` or `MIT`, carries no text: the artefacts hold the published
 * texts. A custom one carries the text and file extension the config gives.
 */
export interface ILicenseModel {
  /** The SPDX identifier, which `package.json`'s `license` repeats. */
  name: string;
  /** The licence text of a custom licence, or `null` for a built-in one. */
  contents: string | null;
  /** The extension of the licence file, as written (`.md`), or `''` for a built-in licence. */
  extension: string;
}
