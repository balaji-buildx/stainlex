import type { BaseStainlexClient } from '../client';
import type { Fetch, FilePropertyBag } from './builtin-types';
import { StainlexError } from '../core/error';
import type { FinalRequestOptions, RequestOptions } from './request-options';
import type { QueryFormat } from './utils/query';
import { isReadonlyArray } from './utils/values';

/**
 * The path a read stream reports: a string, or anything that prints as one, such as the `Buffer` a
 * Node read stream may hold or a `URL`.
 */
export type ReadStreamPath = string | { toString(): string };

/**
 * A Node `fs.ReadStream`, by its shape: an async iterable of bytes that knows the path it reads, which
 * names the uploaded file.
 */
export type FsReadStream = AsyncIterable<Uint8Array> & { path: ReadStreamPath };

/**
 * A value that reads like a `Blob`, judged by its members rather than its class, so a `Blob` from
 * another package (node-fetch, fetch-blob) or another realm is accepted too.
 */
export type BlobShaped = {
  readonly size: number;
  readonly type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
  slice(start?: number, end?: number): BlobShaped;
  text(): Promise<string>;
};

/** A blob-shaped value that also has a name and a modification time, as a `File` does. */
export type FileShaped = BlobShaped & { readonly name: string; readonly lastModified: number };

/**
 * A value that reads like a fetch `Response`, judged by its members: the URL it came from, and a way
 * to read its whole body as a blob. A `Response` from node-fetch or undici is accepted too.
 */
export type ResponseShaped = { readonly url: string; blob(): Promise<BlobShaped> };

/** A Bun file, typed by its members so no Bun type library is needed: a `Blob` that may carry a name. */
interface BunFile extends Blob {
  readonly name?: string | undefined;
}

/**
 * A value that can be sent as a file: a `File`, a fetch `Response`, a Node read stream, or a Bun file,
 * which any `Blob` also is. `toFile` turns anything else that holds bytes into a `File`.
 */
export type Uploadable = File | Response | FsReadStream | BunFile;

/** One piece of a file's contents, as the `File` constructor takes it: text, bytes or a `Blob`. */
export type BlobLikePart = string | Uint8Array | Blob;

/**
 * The contents read from an upload, with the name, media type and modification time it carried, when
 * it carried any.
 */
export type FileSource = {
  parts: BlobLikePart[];
  name: string | undefined;
  type: string | undefined;
  lastModified: number | undefined;
};

/** How a multipart body writes an array: the values of `multipart_settings.array_format`. */
export type MultipartArrayFormat = QueryFormat['arrayFormat'];

/**
 * How this SDK writes arrays into multipart bodies: `multipart_settings.array_format`, else
 * `brackets` (F15 contracts 3 and 4).
 */
export const multipartArrayFormat: MultipartArrayFormat =
  /* @stainlex-slot multipartArrayFormat */ 'brackets';

/** The name a file gets when nothing it was given or built from names it (M2-Q19). */
const fallbackFileName = 'unknown_file';

/**
 * The media type a file gets when nothing it was given or built from types it: the task 68 pin
 * (M2-Q19). The Anthropic SDK sets no type of its own here (AN-M2b 1), so Stainless's choice is
 * UNCONFIRMED.
 */
const fallbackFileType = 'application/octet-stream';

/** One part of a form: the name it is sent under, and its text or its file. */
type FormPart = [name: string, value: string | File];

/** The properties, in order, that may name an upload; the first that holds a name wins. */
const nameProperties = ['name', 'url', 'filename', 'path'] as const;

/**
 * Checks that the runtime has a global `File`, which every upload is built as.
 *
 * The message's first sentence is the reference SDK's, which its `tests/uploads.test.ts` pins; on a
 * Node.js older than 20 it adds what to upgrade to.
 *
 * @throws {StainlexError} when `File` is missing, as on Node 18.
 */
export const checkFileSupport = (): void => {
  if (typeof File === 'undefined') {
    const nodeVersion = typeof process === 'undefined' ? undefined : process.versions.node;
    const isOldNode = nodeVersion !== undefined && parseInt(nodeVersion, 10) < 20;
    throw new StainlexError(
      `\`File\` is not defined as a global, which is required for file uploads.${isOldNode ? ' On Node.js, use version 20 or later.' : ''}`,
    );
  }
};

/**
 * Builds a `File` from its contents. A missing name becomes `unknown_file`, and a missing or empty
 * media type `application/octet-stream`.
 */
export const makeFile = (
  parts: BlobLikePart[],
  name: string | undefined,
  options: FilePropertyBag = {},
): File => {
  checkFileSupport();
  const type = options.type === undefined || options.type === '' ? fallbackFileType : options.type;
  return new File(parts, name ?? fallbackFileName, { ...options, type });
};

/**
 * Reads one naming property of an upload as text: a string as it is, bytes (a `Buffer` path) decoded,
 * and, for `path` only, any other object as it prints, such as a `URL`. `undefined` when it holds none.
 */
const readNameText = (value: object, property: (typeof nameProperties)[number]): string | undefined => {
  const candidate: unknown = property in value ? Reflect.get(value, property) : undefined;
  if (typeof candidate === 'string') {
    return candidate;
  }
  if (candidate instanceof Uint8Array) {
    return new TextDecoder().decode(candidate);
  }
  return property === 'path' && isPrintablePath(candidate) ? candidate.toString() : undefined;
};

/** Whether a stream's `path` is an object that prints as a path, such as a `URL`. */
const isPrintablePath = (candidate: unknown): candidate is Exclude<ReadStreamPath, string> =>
  typeof candidate === 'object' && candidate !== null;

/**
 * Finds the file name an upload carries: its `name`, `url`, `filename` or `path`, the first that is
 * set, reduced to its last path segment (a URL loses its query and fragment first). `undefined` when
 * none is set.
 */
export const getName = (value: object): string | undefined => {
  for (const property of nameProperties) {
    const text = readNameText(value, property);
    if (text === undefined || text === '') {
      continue;
    }
    const path = property === 'url' ? text.replace(/[?#].*$/, '') : text;
    const lastSegment = path.split(/[\\/]/).pop() ?? '';
    return lastSegment === '' ? undefined : lastSegment;
  }
  return undefined;
};

/** Views raw bytes, an `ArrayBuffer` or any typed array or `DataView`, as a `Uint8Array`, uncopied. */
export const toBytes = (bytes: ArrayBuffer | ArrayBufferView): Uint8Array =>
  bytes instanceof ArrayBuffer ?
    new Uint8Array(bytes)
  : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Whether a value is an async iterable, such as a Node read stream. */
export const isAsyncIterable = (value: unknown): value is AsyncIterable<unknown> =>
  typeof value === 'object' && value !== null && Symbol.asyncIterator in value;

/** Whether every named member of an object is a function. */
const hasMethods = (value: object, methodNames: readonly string[]): boolean =>
  methodNames.every((methodName) => typeof Reflect.get(value, methodName) === 'function');

/**
 * Whether a value reads like a `Blob`: a numeric `size`, a string `type`, and `arrayBuffer`, `slice`
 * and `text` methods. A real `Blob` passes at once.
 */
export const isBlobShaped = (value: unknown): value is BlobShaped =>
  value instanceof Blob ||
  (typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'size') === 'number' &&
    typeof Reflect.get(value, 'type') === 'string' &&
    hasMethods(value, ['arrayBuffer', 'slice', 'text']));

/** Whether a value reads like a `File`: blob-shaped, with a string `name` and a numeric `lastModified`. */
export const isFileShaped = (value: unknown): value is FileShaped =>
  isBlobShaped(value) &&
  typeof Reflect.get(value, 'name') === 'string' &&
  typeof Reflect.get(value, 'lastModified') === 'number';

/**
 * Whether a value reads like a fetch `Response`: a string `url` and a `blob` method. A real
 * `Response` passes at once.
 */
export const isResponseShaped = (value: unknown): value is ResponseShaped =>
  value instanceof Response ||
  (typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'url') === 'string' &&
    hasMethods(value, ['blob']));

/** Reads a blob-shaped value as a `File` part: a real `Blob` as it is, any other through its bytes. */
const readBlobPart = async (blob: BlobShaped): Promise<BlobLikePart> =>
  blob instanceof Blob ? blob : new Uint8Array(await blob.arrayBuffer());

/**
 * Reads an upload's contents into memory, with the name, type and modification time it carries: a
 * blob-shaped value (its `lastModified` too when it is file-shaped), a response-shaped value through
 * `blob()` (typed by its `Content-Type`), and an async iterable chunk by chunk, typed by its first
 * chunk that carries a type. `undefined` for a value that is none of these.
 *
 * @throws {TypeError} for a stream chunk that is not text, bytes or blob-shaped.
 */
export const readUploadSource = async (value: unknown): Promise<FileSource | undefined> => {
  if (isBlobShaped(value)) {
    const lastModified = isFileShaped(value) ? value.lastModified : undefined;
    return { parts: [await readBlobPart(value)], name: getName(value), type: value.type, lastModified };
  }
  if (isResponseShaped(value)) {
    const contents = await value.blob();
    const parts = [await readBlobPart(contents)];
    return { parts, name: getName(value), type: contents.type, lastModified: undefined };
  }
  if (!isAsyncIterable(value)) {
    return undefined;
  }
  const parts: BlobLikePart[] = [];
  let type: string | undefined;
  for await (const chunk of value) {
    if (type === undefined && isBlobShaped(chunk) && chunk.type !== '') {
      type = chunk.type;
    }
    parts.push(await toBlobLikePart(chunk));
  }
  return { parts, name: getName(value), type, lastModified: undefined };
};

/**
 * Turns one chunk of an upload stream into a part a `File` can be built from.
 *
 * @throws {TypeError} for a chunk that is not text, bytes or blob-shaped.
 */
const toBlobLikePart = async (chunk: unknown): Promise<BlobLikePart> => {
  if (typeof chunk === 'string') {
    return chunk;
  }
  if (isBlobShaped(chunk)) {
    return readBlobPart(chunk);
  }
  if (chunk instanceof ArrayBuffer || ArrayBuffer.isView(chunk)) {
    return toBytes(chunk);
  }
  throw new TypeError(
    `An upload stream gave a chunk of type ${typeof chunk}, which is not text, bytes or a Blob.`,
  );
};

/**
 * Turns an upload into a `File` held in memory, so a retried request sends the same bytes (M2-Q20).
 * A `File` that already has a name is used as it is.
 */
const bufferUpload = async (value: unknown): Promise<File | undefined> => {
  if (value instanceof File && value.name !== '') {
    return value;
  }
  const source = await readUploadSource(value);
  return source === undefined ? undefined : makeFile(source.parts, source.name, buildFileOptions(source));
};

/**
 * Builds the `File` options an upload carried: its media type and modification time, each left out
 * when it carried none, so no `undefined` option is passed.
 */
export const buildFileOptions = ({ type, lastModified }: FileSource): FilePropertyBag => ({
  ...(type === undefined ? {} : { type }),
  ...(lastModified === undefined ? {} : { lastModified }),
});

/** Whether a value is sent as one text part. */
const isScalar = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/** The name each array entry is sent under, for every format that sends one part per entry. */
const arrayEntryNames: Record<
  Exclude<MultipartArrayFormat, 'comma'>,
  (key: string, index: number) => string
> = {
  brackets: (key) => `${key}[]`,
  repeat: (key) => key,
  indices: (key, index) => `${key}[${index}]`,
};

/**
 * Lists the parts one form value is sent as, buffering every upload in it: nothing for `undefined`, a
 * text part for a string, number or boolean, a file part for an upload, one part per array entry as
 * the array format says, and one part per property of an object, as `key[name]`.
 *
 * @throws {TypeError} for `null` (send the string `'null'` instead) and for any other kind of value.
 * @throws {StainlexError} for an array under `comma` that holds anything but text, numbers and booleans.
 */
const collectFormParts = async (
  key: string,
  value: unknown,
  arrayFormat: MultipartArrayFormat,
): Promise<FormPart[]> => {
  if (value === undefined) {
    return [];
  }
  if (value === null) {
    throw new TypeError(
      `The form value "${key}" is null, which a form cannot send. To send the text null, pass the string 'null'.`,
    );
  }
  if (isScalar(value)) {
    return [[key, String(value)]];
  }
  const file = await bufferUpload(value);
  if (file !== undefined) {
    return [[key, file]];
  }
  if (isReadonlyArray(value)) {
    return collectArrayParts(key, value, arrayFormat);
  }
  if (typeof value !== 'object') {
    throw new TypeError(
      `The form value "${key}" is a ${typeof value}; expected a string, number, boolean, array, object, File, Blob, Response or stream.`,
    );
  }
  const nested = await Promise.all(
    Object.entries(value).map(([name, entry]) => collectFormParts(`${key}[${name}]`, entry, arrayFormat)),
  );
  return nested.flat();
};

/**
 * Lists the parts of an array value: under `comma`, one part of its entries joined by `,`; otherwise
 * one part per entry, named as `arrayEntryNames` says.
 */
const collectArrayParts = async (
  key: string,
  entries: readonly unknown[],
  arrayFormat: MultipartArrayFormat,
): Promise<FormPart[]> => {
  if (arrayFormat === 'comma') {
    return joinCommaPart(key, entries);
  }
  const nameEntry = arrayEntryNames[arrayFormat];
  const nested = await Promise.all(
    entries.map((entry, index) => collectFormParts(nameEntry(key, index), entry, arrayFormat)),
  );
  return nested.flat();
};

/**
 * Joins an array's entries into the one part the `comma` format sends; an empty array sends none.
 *
 * @throws {TypeError} for a `null` entry.
 * @throws {StainlexError} for an entry that is a file, an array or an object, which cannot be joined.
 */
const joinCommaPart = (key: string, entries: readonly unknown[]): FormPart[] => {
  const sent = entries.filter((entry) => entry !== undefined);
  if (sent.includes(null)) {
    throw new TypeError(`The form array "${key}" holds null, which a form cannot send.`);
  }
  if (!sent.every(isScalar)) {
    throw new StainlexError(
      `The form array "${key}" holds a file or an object, but the comma array format can only join strings, numbers and booleans.`,
    );
  }
  return sent.length === 0 ? [] : [[key, sent.map(String).join(',')]];
};

/**
 * Builds the `FormData` of a multipart body. Every upload in it is buffered into a `File` first, so a
 * retried request sends the same form (M2-Q20). Uploads are buffered concurrently, but the parts are
 * added in the body's key order, so the form never depends on which upload finished first.
 *
 * @param body - the request body; each property is one form value.
 * @param _fetch - the client, or the `fetch`, that sends the form. It is not read: it keeps the
 *   reference signature, `createForm(body, fetch)` (hypeman-ts `22f83f9d` `src/internal/uploads.ts:125`).
 *   The reference uses it to check that the `fetch` can send the global `FormData`; that check is not
 *   made here.
 * @param arrayFormat - how arrays are written; this SDK's `multipartArrayFormat` by default.
 * @throws {StainlexError} when the runtime has no `File`, or a `comma` array holds a file or object.
 * @throws {TypeError} for a `null` value, or a value a form cannot send.
 */
export const createForm = async (
  body: object | undefined,
  _fetch: BaseStainlexClient | Fetch,
  arrayFormat: MultipartArrayFormat = multipartArrayFormat,
): Promise<FormData> => {
  checkFileSupport();
  const form = new FormData();
  const partsByKey = await Promise.all(
    Object.entries(body ?? {}).map(([key, value]) => collectFormParts(key, value, arrayFormat)),
  );
  for (const [name, value] of partsByKey.flat()) {
    form.append(name, value);
  }
  return form;
};

/**
 * Turns a call's options into a multipart request: the same options with the body built into a
 * `FormData`. No `Content-Type` is set, so `fetch` writes the header with the form's boundary.
 *
 * @param opts - the call's options, whose `body` holds the form's values.
 * @param fetch - the client, or the `fetch`, that sends the request. It is not read: it exists only so
 *   the generated call keeps the reference form, `multipartFormRequestOptions({ body, ...options },
 *   this._client)`, and a caller may pass a `fetch` instead, as the reference allows. The reference
 *   also uses it to check that the `fetch` can send the global `FormData`; that check is not made
 *   here, so a `fetch` that cannot (such as node-fetch v2) is not caught.
 */
export const multipartFormRequestOptions = async <Options extends RequestOptions | FinalRequestOptions>(
  opts: Options,
  fetch: BaseStainlexClient | Fetch,
): Promise<Options> => {
  const body = typeof opts.body === 'object' && opts.body !== null ? opts.body : undefined;
  return { ...opts, body: await createForm(body, fetch) };
};
