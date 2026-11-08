/**
 * The params of `beta.files.upload` both SDKs are called with: one file.
 */
export interface IFileUploadBody {
  /** The file to upload, a standard `File`, which both SDKs' `Uploadable` takes. */
  file: File;
}
