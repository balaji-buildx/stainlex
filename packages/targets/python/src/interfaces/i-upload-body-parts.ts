import type { ArrayFormat, RequestEncoding } from '@stainlex/sdk-model';

import type { IPythonArgument } from './i-python-argument.js';

/**
 * How one resource method sends a request body that is not JSON, read from the SDK model and
 * checked writable. Unconfirmed name.
 */
export interface IUploadBodyParts {
  /** How the body travels: `multipart`, `binary`, `text` or `ndjson`. */
  encoding: RequestEncoding;
  /** The media type the body is sent as, which a raw body names in `Content-Type`. */
  mediaType: string;
  /**
   * The one positional argument that holds a raw body (`body: FileContent`, `body: str`); `null`
   * for a multipart body, whose fields are the keyword arguments.
   */
  positionalArgument: IPythonArgument | null;
  /**
   * Where `extract_files` finds a file in the body: each path lists the keys down to it, a list
   * entry written `<array>`. Empty for a raw body.
   */
  filePaths: ReadonlyArray<readonly string[]>;
  /** The multipart array format when it is not the base client's `brackets`, else `null`. */
  nonDefaultArrayFormat: ArrayFormat | null;
}
