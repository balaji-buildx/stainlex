import type { FilePropertyBag } from './builtin-types';
import {
  buildFileOptions,
  checkFileSupport,
  makeFile,
  readUploadSource,
  toBytes,
  type BlobShaped,
  type FileSource,
  type ResponseShaped,
} from './uploads';

/**
 * A value read like a fetch `Response`: a string `url` and a `blob()` method, so a DOM, node-fetch or
 * undici response is accepted alike. The reference SDK's name for it (hypeman-ts `22f83f9d`
 * `src/internal/to-file.ts:57`, AN 0.85.0 `src/internal/to-file.ts:57`).
 */
export type ResponseLike = ResponseShaped;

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
 * A string is read at run time as the file's contents, though `ToFileInput` leaves it out, so a file
 * path is not passed by mistake (the reference SDK's behaviour, which its `tests/uploads.test.ts`
 * pins).
 *
 * @throws {StainlexError} when the runtime has no global `File`, before the value is read.
 * @throws {TypeError} when the value is none of the inputs above, naming its type, constructor and
 *   own properties, or a stream gives a chunk that is not text, bytes or a `Blob`.
 */
export async function toFile(
  value: ToFileInput | PromiseLike<ToFileInput>,
  name?: string | null,
  options?: FilePropertyBag,
): Promise<File> {
  checkFileSupport();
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
 * Reads a `toFile` input into memory: text or raw bytes as one part with no name or type, anything
 * else as an upload is read.
 *
 * @throws {TypeError} when the value is none of the `ToFileInput` kinds.
 */
async function readFileSource(input: unknown): Promise<FileSource> {
  if (typeof input === 'string') {
    return { parts: [input], name: undefined, type: undefined, lastModified: undefined };
  }
  if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
    return { parts: [toBytes(input)], name: undefined, type: undefined, lastModified: undefined };
  }
  const source = await readUploadSource(input);
  if (source === undefined) {
    throw new TypeError(describeUnreadable(input));
  }
  return source;
}

/**
 * The message for a value `toFile` cannot read, in the reference SDK's words, which its
 * `tests/uploads.test.ts` pins: its type, then its constructor's name and own property names when
 * it is an object.
 */
function describeUnreadable(input: unknown): string {
  if (typeof input !== 'object' || input === null) {
    return `Unexpected data type: ${typeof input}`;
  }
  const constructorValue: unknown = Reflect.get(input, 'constructor');
  const constructorName = typeof constructorValue === 'function' ? constructorValue.name : '';
  const constructorText = constructorName !== '' ? `; constructor: ${constructorName}` : '';
  const props = Object.getOwnPropertyNames(input).map((name) => JSON.stringify(name));
  return `Unexpected data type: object${constructorText}; props: [${props.join(', ')}]`;
}
