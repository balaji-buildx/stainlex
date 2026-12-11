/**
 * The names the Deno shim binds for a script (design section 10): the Runscope objects and the vendored library
 * globals. `expect`, `should`, `console`, `encode_base64`, `decode_base64`, `runscope_bucket` and `get_secret` are
 * Runscope globals (raw 11 section 3) the shim does not bind, so a script using one is `manual`.
 * `marknote` and chai-fuzzy are not vendored either. Binding names are UNCONFIRMED (raw 11 section 3.6).
 */
export const runscopeShimGlobals: ReadonlySet<string> = new Set([
  'request',
  'response',
  'variables',
  'assert',
  'log',
  '_',
  'moment',
  'CryptoJS',
  'chai',
]);

/**
 * The names every JavaScript engine provides, the built-ins raw 11 section 3.6 lists among them: a script may use
 * these without the shim.
 */
export const javaScriptBuiltInGlobals: ReadonlySet<string> = new Set([
  'undefined',
  'NaN',
  'Infinity',
  'arguments',
  'globalThis',
  'Object',
  'Function',
  'Array',
  'String',
  'Number',
  'Boolean',
  'Symbol',
  'BigInt',
  'Math',
  'Date',
  'RegExp',
  'JSON',
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'Promise',
  'Proxy',
  'Reflect',
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'ReferenceError',
  'EvalError',
  'URIError',
  'parseInt',
  'parseFloat',
  'isNaN',
  'isFinite',
  'decodeURI',
  'decodeURIComponent',
  'encodeURI',
  'encodeURIComponent',
  'escape',
  'unescape',
  'btoa',
  'atob',
]);
