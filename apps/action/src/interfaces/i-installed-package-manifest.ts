/** The field the action reads from an installed package's `package.json` (M6 task 596). */
export interface IInstalledPackageManifest {
  /** The installed version, absent from a malformed manifest. */
  version?: string;
}
