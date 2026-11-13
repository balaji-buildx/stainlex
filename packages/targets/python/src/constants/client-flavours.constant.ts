import type { IClientFlavour } from '../interfaces/i-client-flavour.js';

/**
 * The synchronous client class (`I _client.py:44@12b6674`): the header says `false`
 * (`A _client.py:179@40155da`).
 */
export const syncClientFlavour: IClientFlavour = {
  classNamePrefix: '',
  baseClass: 'SyncAPIClient',
  httpClientType: 'httpx.Client',
  defaultHttpClientClass: 'DefaultHttpxClient',
  docstringAdjective: 'synchronous',
  httpxDocumentationAnchor: 'client',
  asyncHeaderValue: '"false"',
  isAsync: false,
};

/**
 * The async client class (`I _client.py:242@12b6674`): the header names the running async library,
 * read through `sniffio` (`A _client.py:419@40155da`).
 */
export const asyncClientFlavour: IClientFlavour = {
  classNamePrefix: 'Async',
  baseClass: 'AsyncAPIClient',
  httpClientType: 'httpx.AsyncClient',
  defaultHttpClientClass: 'DefaultAsyncHttpxClient',
  docstringAdjective: 'async',
  httpxDocumentationAnchor: 'asyncclient',
  asyncHeaderValue: 'f"async:{get_async_library()}"',
  isAsync: true,
};
