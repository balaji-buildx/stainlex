/** A function with the signature of the global `fetch`, which the client sends requests with. */
export type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * How the `Blob` and `File` constructors write the line endings of text parts: as given, or as the
 * platform's. Declared here because the global type is missing from some runtimes' type libraries.
 */
type EndingType = 'native' | 'transparent';

/**
 * The options of the builtin `Blob` constructor, declared here because the global type is missing
 * from some runtimes' type libraries: its media type and how line endings in text parts are written.
 *
 * https://developer.mozilla.org/docs/Web/API/Blob/Blob#options
 */
export interface BlobPropertyBag {
  endings?: EndingType;
  type?: string;
}

/**
 * The options of the builtin `File` constructor: a `Blob`'s, and the file's modification time.
 *
 * https://developer.mozilla.org/docs/Web/API/File/File#options
 */
export interface FilePropertyBag extends BlobPropertyBag {
  lastModified?: number;
}

/**
 * The builtin `RequestInit`, under a name of its own, so an import can rename it when it clashes.
 *
 * https://developer.mozilla.org/docs/Web/API/RequestInit
 */
type _RequestInit = RequestInit;

/**
 * The builtin `Response`, under a name of its own, so an import can rename it when it clashes.
 *
 * https://developer.mozilla.org/docs/Web/API/Response
 */
type _Response = Response;

/**
 * What the first argument of `fetch` may be.
 *
 * https://developer.mozilla.org/docs/Web/API/Window/fetch#resource
 */
type _RequestInfo = Request | URL | string;

export type { _RequestInfo as RequestInfo, _RequestInit as RequestInit, _Response as Response };
