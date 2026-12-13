/** Where one setup downloads from and writes to, resolved from the request and the pins (R2). */
export interface IDenoSetupTarget {
  /** The pinned zip's URL under the request's release URL. */
  readonly archiveUrl: string;
  /** The pinned SHA-256 of the zip, lower-case hex. */
  readonly archiveSha256: string;
  /** `<cache>/<toolDirectory>/<version>/<platform>-<arch>`, which holds the executable and its marker. */
  readonly binaryDirectory: string;
  /** The executable inside {@link binaryDirectory}: `deno`, or `deno.exe` on Windows. */
  readonly denoPath: string;
  /** `<cache>/<denoDirectory>`, the `DENO_DIR`; `null` for a binary-only setup. */
  readonly denoDirectory: string | null;
  /** The registry `deno cache` fetches from, with a trailing slash. */
  readonly npmRegistry: string;
  /** The setup key the markers hold: the version, the platform, the zip's hash and the lock. */
  readonly setupKey: string;
}
