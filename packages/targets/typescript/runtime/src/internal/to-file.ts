import type { FilePropertyBag } from './builtin-types';
import {
  buildFileOptions,
  makeFile,
  readUploadSource,
  toBytes,
  type BlobShaped,
  type FileSource,
  type ResponseShaped,
} from './uploads';

/**
 * Anything `toFile` can turn into a `File`: a `File` or `Blob`, or anything blob-shaped; a fetch
 * `Response`, or anything response-shaped; raw bytes (an `ArrayBuffer`, a typed array or a
 * `DataView`); or an async iterable of file contents, such as a Node read stream, whose every chunk is
 * text, bytes or blob-shaped. The shapes are judged by members, not classes, so values from node-fetch,
 * undici or another realm are accepted.
 */
export type ToFileInput =
  BlobShaped | ResponseShaped | ArrayBuffer | ArrayBufferView | AsyncIterable<unknown>;

/**
 * Builds a `File` to upload from bytes, a `Blob`, a `Response` or a stream, reading the whole value
 * into memory, so a request that sends it can be retried with the same bytes.
 *
 * The name is `name` when given, else the one the value carries (a `File`'s name, the last segment of
 * a `Response`'s URL path or of a read stream's path), else `unknown_file`. The media type is
 * `options.type` when given, else the value's own (a `Blob`'s type, a `Response`'s `Content-Type`, or
 * the first typed part of a stream), else `application/octet-stream`. A `File` keeps its
 * `lastModified` unless `options` give one. A `File` given with no name and no options is returned as
 * it came.
 *
 * @param value - the contents, or a promise of them.
 * @param name - the file's name.
 * @param options - the file's media type and modification time.
 * @throws {TypeError} when the value is none of the inputs above, or a stream gives a chunk that is
 *   not text, bytes or a `Blob`.
 */
export async function toFile(
  value: ToFileInput | PromiseLike<ToFileInput>,
  name?: string | null,
  options?: FilePropertyBag,
): Promise<File> {
  const input = await value;
  const hasName = name !== undefined && name !== null;
  if (input instanceof File && !hasName && options === undefined) {
    return input;
  }
  const source = await readFileSource(input);
  return makeFile(source.parts, hasName ? name : source.name, {
    ...buildFileOptions(source),
    ...options,
  });
}

/**
 * Reads a `toFile` input into memory: raw bytes as one part with no name or type, anything else as an
 * upload is read.
 *
 * @throws {TypeError} when the value is none of the `ToFileInput` kinds.
 */
async function readFileSource(input: unknown): Promise<FileSource> {
  if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
    return { parts: [toBytes(input)], name: undefined, type: undefined, lastModified: undefined };
  }
  const source = await readUploadSource(input);
  if (source === undefined) {
    throw new TypeError(
      `toFile cannot read ${Object.prototype.toString.call(input)}; expected a File, Blob, Response, ArrayBuffer, typed array or async iterable.`,
    );
  }
  return source;
}
