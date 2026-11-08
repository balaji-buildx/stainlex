import type { IFileUploadBody } from './i-file-upload-body.js';

/**
 * The generated SDK's `beta.files` resource, as M2b writes its upload and download (F15, task 69).
 */
export interface IGeneratedFilesResource {
  /** `POST /v1/files`, a multipart upload. */
  upload(body: IFileUploadBody): Promise<unknown>;
  /** `GET /v1/files/{file_id}/content`, which resolves to the unread `Response`. */
  download(fileId: string): Promise<Response>;
}
