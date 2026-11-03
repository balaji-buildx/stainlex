import { clientHttpHelperMethods } from './client-http-helpers.constant.js';

/**
 * The members every generated client class declares besides its options and resources: the
 * resolved defaults, the constructor, the authentication and request machinery, one HTTP helper
 * per method, and the page-list helpers an SDK with a pagination scheme declares (F13). A
 * `$client` method with one of these names would replace it, so it is refused.
 */
export const clientMemberNames: readonly string[] = [
  'baseURL',
  'maxRetries',
  'timeout',
  'constructor',
  'authHeaders',
  'request',
  'getAPIList',
  'requestAPIList',
  ...clientHttpHelperMethods,
];
