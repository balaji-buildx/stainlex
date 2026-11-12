/**
 * The `RequestConfig` fields of the v2 runtime that a client option's own field would collide with
 * (H:internal/requestconfig/requestconfig.go:213-234@8dd4897): an option named like one of these is
 * not free, because `RequestConfig` would declare the field twice.
 */
export const requestConfigFieldNames: readonly string[] = [
  'MaxRetries',
  'RequestTimeout',
  'Context',
  'Request',
  'BaseURL',
  'DefaultBaseURL',
  'CustomHTTPDoer',
  'HTTPClient',
  'Middlewares',
  'ResponseBodyInto',
  'ResponseInto',
  'Body',
];

/**
 * The option functions the v2 runtime's `option` package declares itself
 * (H:option/requestoption.go@8dd4897, H:option/middleware.go@8dd4897): an option whose
 * `With<Option>` is one of these is not free.
 */
export const runtimeOptionFunctionNames: readonly string[] = [
  'WithBaseURL',
  'WithDebugLog',
  'WithHTTPClient',
  'WithHeader',
  'WithHeaderAdd',
  'WithHeaderDel',
  'WithJSONDel',
  'WithJSONSet',
  'WithMaxRetries',
  'WithMiddleware',
  'WithQuery',
  'WithQueryAdd',
  'WithQueryDel',
  'WithRequestBody',
  'WithRequestTimeout',
  'WithResponseBodyInto',
  'WithResponseInto',
];
