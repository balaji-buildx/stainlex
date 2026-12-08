/**
 * What differs between the synchronous client class and its async twin in `_client.py`
 * (`I _client.py:44-239,242-437@12b6674`: the two classes are otherwise the same text).
 */
export interface IClientFlavour {
  /** The prefix of the class name: empty for the sync class, `Async` for its twin. */
  classNamePrefix: string;
  /** The runtime base class: `SyncAPIClient` or `AsyncAPIClient`. */
  baseClass: string;
  /** The `httpx` client the `http_client` argument takes: `httpx.Client` or `httpx.AsyncClient`. */
  httpClientType: string;
  /** The runtime's default `httpx` client, named in the `http_client` comment. */
  defaultHttpClientClass: string;
  /** The word the constructor docstring uses for the class: `synchronous` or `async`. */
  docstringAdjective: string;
  /** The httpx documentation anchor of the `http_client` comment: `client` or `asyncclient`. */
  httpxDocumentationAnchor: string;
  /** The Python expression of the `X-Stainless-Async` header's value. */
  asyncHeaderValue: string;
  /** Whether a resource property gives the async twin of the resource class. */
  isAsync: boolean;
}
