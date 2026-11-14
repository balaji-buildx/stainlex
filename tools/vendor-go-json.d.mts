import type {
  IGoJsonVendorPlan,
  IVendorEdit,
  IVendoredFile,
} from './interfaces/vendor-manifest.interface.ts';

/** The module path every runtime import names; the writer renames it per SDK. */
export const vendorRuntimeModulePath: string;

/** Plans the vendoring without reading anything. */
export function planGoJsonVendor(repositoryRoot: string): IGoJsonVendorPlan;

/** Hashes a vendored file's LF text into its SHA-256, in hex. */
export function hashVendoredContent(content: string): string;

/** Applies the edits declared for one file; an anchor must occur exactly as often as declared. */
export function applyVendorEdits(
  file: string,
  content: string,
  edits: readonly IVendorEdit[],
): string;

/** Renders every vendored file, `LICENSE` included, from the seeded toolchain module. */
export function renderVendoredGoJson(repositoryRoot: string): IVendoredFile[];

/** Writes the vendored files and the manifest. */
export function vendorGoJson(repositoryRoot: string): void;
