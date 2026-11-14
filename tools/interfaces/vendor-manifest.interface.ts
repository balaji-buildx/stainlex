/**
 * One stainlex edit to a vendored Go source file: an exact anchor, what replaces it, and how many
 * times the anchor occurs in the upstream file. A count that differs fails the vendoring, so a new
 * upstream base can never be edited silently in the wrong place.
 */
export interface IVendorEdit {
  /** The vendored file's name, such as `encode.go`. */
  readonly file: string;
  /** The exact upstream text replaced. */
  readonly anchor: string;
  /** The text put in its place. */
  readonly replacement: string;
  /** How many times the anchor occurs in the upstream file; each occurrence is replaced. */
  readonly occurrences: number;
}

/** One file of a vendored tree, as recorded in the vendor manifest. */
export interface IVendorManifestFile {
  /** Its path in the vendored tree, POSIX-separated. */
  readonly path: string;
  /** Its path in the upstream module, relative to the module's root, such as `src/encoding/json/decode.go`. */
  readonly sourcePath: string;
  /** The SHA-256 of the upstream file, with LF line endings. */
  readonly sourceSha256: string;
  /** The SHA-256 of the vendored file as shipped, with LF line endings. */
  readonly sha256: string;
}

/** A vendored file as the vendoring renders it: its manifest record and its content. */
export interface IVendoredFile extends IVendorManifestFile {
  /** The file as shipped. */
  readonly content: string;
}

/** `packages/targets/go/vendor-manifest.json`: where a vendored tree came from, file by file. */
export interface IVendorManifest {
  /** The upstream module and directory, such as `golang.org/toolchain@v0.0.1-go1.24.0 src/encoding/json`. */
  readonly source: string;
  /** Every vendored file, sorted by path. */
  readonly files: readonly IVendorManifestFile[];
}

/** Where the `encoding/json` vendoring reads and writes, decided without reading anything. */
export interface IGoJsonVendorPlan {
  /** The toolchain module's root in the seeded module cache. */
  readonly moduleDirectory: string;
  /** Its `src/encoding/json`. */
  readonly sourceDirectory: string;
  /** The vendored package in the v2 runtime layer. */
  readonly targetDirectory: string;
  /** The manifest, outside the runtime layer so it never ships. */
  readonly manifestPath: string;
}
