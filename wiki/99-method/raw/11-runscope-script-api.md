---
title: Raw 11 — The Runscope script API (BlazeMeter API Monitoring)
round: monitor
date: 2026-12-11
---

# Raw 11 — The Runscope script API (2026-12-11)

Spike 902 for **F48, stainlex monitor**. It records the globals and members a Runscope (BlazeMeter API Monitoring)
user script sees, for the Deno shim of the Runscope importer (tasks 956, 957, 909). Read-only fetches ran on
**2026-12-11** under the provisional U-2 ruling. Each URL below was retrieved on 2026-12-11; the archive link for each
is `https://web.archive.org/web/2026*/<url>`. Vendor documentation is paraphrased, never copied. Anything the pages do
not state is marked **UNCONFIRMED**. This page is immutable once committed; corrections go in a new raw file. Follows
[raw 10](10-monitor-research.md) §1.2.

---

## 1. Sources

| Page | URL | Archive |
|---|---|---|
| Script engine overview | <https://help.blazemeter.com/docs/guide/api-monitoring-script-engine-overview.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-script-engine-overview.html` |
| Included libraries | <https://help.blazemeter.com/docs/guide/api-monitoring-included-libraries.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-included-libraries.html` |
| Post-response scripts | <https://help.blazemeter.com/docs/guide/api-monitoring-post-response-scripts.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-post-response-scripts.html` |
| Pre-request scripts | <https://help.blazemeter.com/docs/guide/api-monitoring-pre-request-scripts.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-pre-request-scripts.html` |
| Initial script | <https://help.blazemeter.com/docs/guide/api-monitoring-initial-script.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-initial-script.html` |
| Secrets management | <https://help.blazemeter.com/docs/guide/api-monitoring-secrets-management.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-secrets-management.html` |
| Dynamic data and request chaining | <https://help.blazemeter.com/docs/guide/api-monitoring-dynamic-data-and-request-chaining.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-dynamic-data-and-request-chaining.html` |
| Validating responses with assertions | <https://help.blazemeter.com/docs/guide/api-monitoring-validating-responses-with-assertions.html> | `https://web.archive.org/web/2026*/https://help.blazemeter.com/docs/guide/api-monitoring-validating-responses-with-assertions.html` |

The pages were read through a summarising fetch tool, not as raw HTML, so member lists are as that tool reported them.

## 2. Where scripts run

- **Three script kinds:** an initial script (before the first step), a pre-request script (before each request step,
  after variables resolve) and a post-response script (after a request step). Pre-request and post-response scripts
  apply to request steps only, not to condition or incoming-request steps.
- **Order across levels:** shared environment, then environment (test settings), then test step. All levels run;
  none overwrite another.
- **Initial script:** sees `variables`, already holding the initial variables. Assertions in it are ignored.
  Whether `request` or `response` exist there is not stated: UNCONFIRMED.
- **Pre-request script:** sees `request` (writable) and `variables`. `response` is absent.
- **Post-response script:** sees `request`, `response` and `variables`.
- **Engine:** sandboxed interpreter compatible with V8 3.28; no Node.js; no network or file access; `require`,
  CommonJS and AMD unsupported. A script must finish within 20 seconds (the same page also advises staying under 3).
  Custom libraries load after the built-ins. Async support, `setTimeout`, memory limits and how a script error is
  reported are not stated: UNCONFIRMED.

## 3. Members found

### 3.1 `request` (pre-request and post-response)

| Member | Type | Notes |
|---|---|---|
| `body` | string | |
| `form` | dictionary, values are arrays | form parameters |
| `headers` | dictionary, values are arrays | |
| `host` | string | |
| `method` | string | |
| `params` | dictionary, values are arrays | URL query parameters |
| `path` | string | |
| `scheme` | string | `http` or `https` |
| `size_bytes` | number | read-only |
| `url` | string | |

Writable except `size_bytes`. Setting `url` or `body` directly wins over `params` and `form`. Post-response scripts
may edit `request.headers` to redact data before storage. The docs advise editing members, never replacing the object.

### 3.2 `response` (post-response only)

| Member | Type | Notes |
|---|---|---|
| `body` | string | editable for redaction |
| `headers` | dictionary, values are arrays | |
| `reason` | string | read-only |
| `response_time_ms` | number | read-only |
| `size_bytes` | number | read-only |
| `status` | number | read-only |

### 3.3 `variables`

- `variables.get(name)` returns a value from the current variable context.
- `variables.set(name, value)` sets a variable for later scripts and requests.
- Initial variables evaluate first; an initial script can overwrite them. Precedence, lowest to highest: global,
  shared environment, individual environment, trigger-URL variables, shared-environment script, individual-environment
  script.
- A request using an undefined `{{var}}` fails the test. Built-in variables and functions (timestamps, random values,
  UUIDs, hashes) work only in the web variable editor, not in scripts.
- Return type of `get` for a missing name, and the value types `set` accepts: UNCONFIRMED.

### 3.4 Assertions

- The Chai `assert` module is included in every script. The post-response page also mentions Chai's `should` and
  `expect` styles; their availability as globals is UNCONFIRMED.
- A failed assertion fails the test. Examples given: `assert(expression, message)`, `assert.ok`, `assert.notOk`,
  `assert.equal`, `assert.notEqual`. Chai 4.3.8 is the bundled version, so its full `assert` API is presumed but not
  enumerated on the page: UNCONFIRMED beyond the five named.
- `chai.config.truncateThreshold = 0` shows full failure messages, per the post-response page.
- The assertions page only says advanced assertions can be written in scripts and does not describe a script API.
- How a pre-request script fails or aborts a request is not stated: UNCONFIRMED.

### 3.5 Helpers

| Member | Type | Notes |
|---|---|---|
| `log(value)` | function | writes a string or pretty-printed object to the test results log; the docs advise against `console.log` |
| `encode_base64(value)` | function | argument and return types UNCONFIRMED |
| `decode_base64(value)` | function | argument and return types UNCONFIRMED |
| `runscope_bucket` | string | key of the bucket the test runs in |
| `get_secret(key)` | function | takes the secret name as a string, returns its value; behaviour for a missing name UNCONFIRMED |

Secrets: results of steps that use `get_secret` have headers and bodies omitted. A secret is at most 4096 characters.
A bucket secret cannot share a name with a team secret.

### 3.6 JavaScript built-ins and libraries

- **Built-ins listed:** `Math`, `Date`, `RegExp`, `parseInt`, `parseFloat`, `decodeURI`, `decodeURIComponent`,
  `encodeURI`, `encodeURIComponent`, `escape`, `unescape`, `btoa`, `atob`. `JSON` is used in the post-response examples
  (`JSON.parse(response.body)`) though not in the built-in list.
- **Libraries** (versions agree with raw 10 §1.2; the page adds that chai-fuzzy is pinned to commit `269c01e` and
  json2.js is dated 2014-02-04):

| Library | Version | Restriction noted |
|---|---|---|
| Underscore.js | 1.13.6 | `_.matches()` deprecated |
| Chai | 4.3.8 | `deepProperty` and `notDeepProperty` unavailable; two `...NotVal` methods renamed `notPropertyVal` and `notDeepPropertyVal` |
| Chai JSON-Schema | 1.1.0 | none |
| chai-fuzzy | 269c01e | none |
| Moment.js | 2.29.4 | includes locales |
| CryptoJS | 3.1.2 | only AES, SHA-1, SHA-256, HMAC-SHA1, HMAC-SHA256, MD5 |
| json2.js | 2014-02-04 | none |
| marknote | 0.5.1 | HTTP retrieval disabled |

- **Global names** the libraries expose (`_`, `moment`, `CryptoJS`, `chai`, `marknote`): `_`, `moment`, `CryptoJS` and
  `chai` appear in the examples or settings above; the exact global names for the rest, and for chai-fuzzy and
  chai-json-schema plugin registration, are UNCONFIRMED.

---

## 4. Shim member table

| Shim member | Type or shape | Source or UNCONFIRMED |
|---|---|---|
| `request.body` | string | script engine overview, 2026-12-11 |
| `request.form` | dictionary of string arrays | script engine overview |
| `request.headers` | dictionary of string arrays | script engine overview |
| `request.host` | string | script engine overview |
| `request.method` | string | script engine overview |
| `request.params` | dictionary of string arrays | script engine overview |
| `request.path` | string | script engine overview |
| `request.scheme` | string, `http` or `https` | script engine overview |
| `request.size_bytes` | number, read-only | script engine overview |
| `request.url` | string | script engine overview |
| `response.body` | string | script engine overview |
| `response.headers` | dictionary of string arrays | script engine overview |
| `response.reason` | string, read-only | script engine overview |
| `response.response_time_ms` | number, read-only | script engine overview |
| `response.size_bytes` | number, read-only | script engine overview |
| `response.status` | number, read-only | script engine overview |
| `variables.get(name)` | function, returns a value | script engine overview; missing-name result UNCONFIRMED |
| `variables.set(name, value)` | function | script engine overview; value types UNCONFIRMED |
| `assert` | Chai assert module | post-response scripts |
| `assert(expression, message)`, `assert.ok`, `assert.notOk`, `assert.equal`, `assert.notEqual` | Chai assert functions | post-response scripts |
| rest of the Chai `assert` API | Chai 4.3.8 | UNCONFIRMED (version from included libraries; members not enumerated) |
| `expect`, `should` | Chai styles | UNCONFIRMED (mentioned, not shown as globals) |
| `chai.config.truncateThreshold` | number | post-response scripts |
| `log(value)` | function, string or object | script engine overview |
| `encode_base64(value)`, `decode_base64(value)` | functions | script engine overview; types UNCONFIRMED |
| `runscope_bucket` | string | script engine overview |
| `get_secret(key)` | function, string to string | secrets management; missing-name behaviour UNCONFIRMED |
| `btoa`, `atob` | functions | script engine overview |
| `_` (Underscore 1.13.6), `moment` (2.29.4), `CryptoJS` (3.1.2) | library globals | included libraries (versions); global names from examples, UNCONFIRMED as exact bindings |
| `marknote`, `JSON` (json2.js) | library globals | included libraries; global names UNCONFIRMED |
| `console` | not supported | script engine overview advises `log()`; whether it throws or is undefined UNCONFIRMED |
| `request` and `response` in initial scripts | absent or present | UNCONFIRMED |
| pre-request failure or abort mechanism | none documented | UNCONFIRMED |
| script error reporting, async, `setTimeout` | behaviour | UNCONFIRMED |
