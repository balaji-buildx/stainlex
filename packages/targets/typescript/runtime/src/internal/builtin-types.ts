/** A function with the signature of the global `fetch`, which the client sends requests with. */
export type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * The options of the builtin `File` constructor, declared here because the global one is missing from
 * some runtimes' type libraries: its media type, how line endings in text parts are written, and its
 * modification time.
 *
 * https://developer.mozilla.org/docs/Web/API/File/File#options
 */
export type FilePropertyBag = {
  type?: string;
  endings?: 'native' | 'transparent';
  lastModified?: number;
};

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
