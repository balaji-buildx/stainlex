/** One Deno release zip, as `denoPins` pins it per platform. */
export interface IDenoPlatform {
  /** The Node `process.platform` it runs on, such as `win32`. */
  readonly platform: string;
  /** The Node `process.arch` it runs on, such as `x64`. */
  readonly arch: string;
  /** The release asset's file name, under the pinned release URL. */
  readonly asset: string;
  /** The SHA-256 of the zip, lower-case hex. */
  readonly sha256: string;
}
