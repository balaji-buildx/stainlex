/**
 * The fields of an SDK's `package.json` that name its declaration entry, which is what a consumer of
 * the published package compiles against.
 */
export interface IPackageManifest {
  /** The declaration entry, relative to the package root (`index.d.ts`). */
  types?: string;
  /** The older spelling of {@link IPackageManifest.types}, read when `types` is absent. */
  typings?: string;
}
