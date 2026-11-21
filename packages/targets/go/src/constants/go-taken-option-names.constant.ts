import type { IGoFieldDeclaration } from '../interfaces/i-go-field-declaration.js';

/**
 * The `RequestConfig` fields of the v2 runtime that the client options' own fields join, in order
 * (H:internal/requestconfig/requestconfig.go:217-220@8dd4897). The `config-fields` template slot
 * writes them, then one field per option.
 */
export const requestConfigSlotFields: readonly IGoFieldDeclaration[] = [
  { name: 'DefaultBaseURL', type: '*url.URL' },
  { name: 'CustomHTTPDoer', type: 'HTTPDoer' },
  { name: 'HTTPClient', type: '*http.Client' },
  { name: 'Middlewares', type: '[]middleware' },
];

/**
 * Every member of the runtime's `RequestConfig` that a client option's field, named in PascalCase,
 * would collide with:
 * - the fields outside the slot (H:internal/requestconfig/requestconfig.go:210-214, 225-232@8dd4897);
 * - the slot's own fields (`requestConfigSlotFields`);
 * - its methods `Execute`, `Clone` and `Apply`
 *   (`runtime/common/internal/requestconfig/requestconfig.go:451, 559, 577`).
 * Go rejects a struct with a field and a method of one name, or two fields of one name.
 */
export const requestConfigMemberNames: readonly string[] = [
  'MaxRetries',
  'RequestTimeout',
  'Context',
  'Request',
  'BaseURL',
  ...requestConfigSlotFields.map(({ name }) => name),
  'ResponseBodyInto',
  'ResponseInto',
  'Body',
  'Execute',
  'Clone',
  'Apply',
];

/**
 * The option functions the v2 runtime's `option` package declares itself
 * (H:option/requestoption.go@8dd4897, H:option/middleware.go@8dd4897): an option whose
 * `With<Option>` is one of these is not free.
 */
export const runtimeOptionFunctionNames: readonly string[] = [
  'WithBaseURL',
  'WithDebugLog',
  'WithGeneratedIdempotencyKey',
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

/**
 * Whether a client option's PascalCase name is already taken in the runtime: by a `RequestConfig`
 * member its field would collide with, or by an option function its `With<Name>` would repeat. The
 * one rule `GoLanguageProfile.isClientOptionNameFree` and `GoShapeFinderService` read.
 *
 * @param fieldName - the option's PascalCase name, for example `APIKey`.
 * @returns `true` when writing the option would not compile.
 */
export const isGoOptionNameTaken = (fieldName: string): boolean =>
  requestConfigMemberNames.includes(fieldName) ||
  runtimeOptionFunctionNames.includes(`With${fieldName}`);
