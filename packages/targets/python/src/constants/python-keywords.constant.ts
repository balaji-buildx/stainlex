/**
 * Python 3's reserved keywords (`keyword.kwlist`), which no generated identifier may be: an argument,
 * option or field named after one would not parse.
 */
export const pythonKeywords: readonly string[] = [
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
];

/**
 * The public members every client class has besides its options and its resources, which a
 * top-level resource's client property would shadow or be shadowed by:
 * - from the runtime's `BaseClient` (`runtime/src/_base_client.py:325-326,597-643`): `max_retries`,
 *   `timeout`, `qs`, `custom_auth`, `auth_headers`, `default_headers`, `default_query`,
 *   `user_agent`, `base_url`, `platform_headers`;
 * - from `SyncAPIClient` and `AsyncAPIClient` (`runtime/src/_base_client.py:889-1211,1302-1620`):
 *   `is_closed`, `close`, `request`, `get`, `post`, `patch`, `put`, `delete`, `get_api_list`;
 * - written on the client itself (`ClientCopyService`, `ClientWrapperService`; `O _client.py@b90fe1f`):
 *   `copy`, `with_options`, `with_raw_response`, `with_streaming_response`.
 */
export const clientMemberNames: readonly string[] = [
  'max_retries',
  'timeout',
  'qs',
  'custom_auth',
  'auth_headers',
  'default_headers',
  'default_query',
  'user_agent',
  'base_url',
  'platform_headers',
  'is_closed',
  'close',
  'request',
  'get',
  'post',
  'patch',
  'put',
  'delete',
  'get_api_list',
  'copy',
  'with_options',
  'with_raw_response',
  'with_streaming_response',
];

/**
 * The type names a nested type may not take in Python: the keywords spelled like a type, PascalCase,
 * which a class of that name would shadow or fail to declare. Nested type naming (F7) reads them
 * through `ITargetWriter.reservedTypeNames`.
 */
export const reservedTypeNames: readonly string[] = pythonKeywords.filter((keyword) =>
  /^[A-Z]/.test(keyword),
);
