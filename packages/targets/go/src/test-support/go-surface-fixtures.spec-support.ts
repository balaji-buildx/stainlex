import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoSurfaceChecklistItem } from '../interfaces/i-go-surface-checklist-item.js';
import type { IGoSurfaceFixture } from '../interfaces/i-go-surface-fixture.js';
import type { IGoSurfacePinnedLine } from '../interfaces/i-go-surface-pinned-line.js';

/** The checklist items of F23 acceptance 2, as the test titles name them. */
export const goChecklistItemNames = {
  packageLayout: 'the package layout',
  newClient: 'NewClient with functional options reading <PREFIX>_API_KEY',
  error: 'the *Error type with DumpRequest and DumpResponse',
  listAutoPaging: 'ListAutoPaging iterators',
  withResponseInto: 'option.WithResponseInto',
  perCallOptions: 'per-call option.* arguments',
} as const;

/** The line every pinned `option/requestoption.go` declares `WithResponseInto` on. */
const withResponseIntoText = 'func WithResponseInto(dst **http.Response) RequestOption {';

/**
 * Builds the pinned lines of one file.
 *
 * @param path - the file's path from the module root.
 * @param entries - each line number with its text, indentation removed.
 * @returns the pinned lines.
 */
function pin(
  path: string,
  entries: ReadonlyArray<readonly [number, string]>,
): IGoSurfacePinnedLine[] {
  return entries.map(([line, text]) => ({ path, line, text }));
}

/**
 * Builds the `*Error` item of one pin: the root alias and the two dump methods of
 * `internal/apierror/apierror.go`.
 *
 * @param aliasLine - the line of `type Error = apierror.Error` in `aliases.go`.
 * @param lines - the lines of `type Error struct {`, `DumpRequest` and `DumpResponse`.
 * @returns the item.
 */
function pinError(
  aliasLine: number,
  [structLine, dumpRequestLine, dumpResponseLine]: readonly [number, number, number],
): IGoSurfaceChecklistItem {
  return {
    item: goChecklistItemNames.error,
    lines: [
      ...pin('aliases.go', [[aliasLine, 'type Error = apierror.Error']]),
      ...pin('internal/apierror/apierror.go', [
        [structLine, 'type Error struct {'],
        [dumpRequestLine, 'func (r *Error) DumpRequest(body bool) []byte {'],
        [dumpResponseLine, 'func (r *Error) DumpResponse(body bool) []byte {'],
      ]),
    ],
  };
}

/**
 * Builds the `NewClient` item of one pin: the environment reader and the constructor of `client.go`.
 *
 * @param prefix - the environment prefix, for example `HYPEMAN`.
 * @param lines - the lines of `DefaultClientOptions`, its `<PREFIX>_API_KEY` lookup and `NewClient`.
 * @param newClientText - the `NewClient` line, whose result is `Client` on v2 and `*Client` on v1.
 * @returns the item.
 */
function pinNewClient(
  prefix: string,
  [defaultsLine, apiKeyLine, newClientLine]: readonly [number, number, number],
  newClientText: string,
): IGoSurfaceChecklistItem {
  return {
    item: goChecklistItemNames.newClient,
    lines: pin('client.go', [
      [defaultsLine, 'func DefaultClientOptions() []option.RequestOption {'],
      [apiKeyLine, `if o, ok := os.LookupEnv("${prefix}_API_KEY"); ok {`],
      [newClientLine, newClientText],
    ]),
  };
}

/** hypeman-go v0.21.0 (H, `8dd4897`): v2, built from its own config `kernel/hypeman@ebac6953`. */
export const hypemanSurface: IGoSurfaceFixture = {
  name: 'hypeman-go',
  referenceDirectory: 'hypeman-go-0.21.0',
  surface: GoSurface.v2,
  configPath: 'test/fixtures/config/real/kernel-hypeman-ebac6953/stainless.yml',
  goTargetOverlay: null,
  checklist: [
    {
      item: goChecklistItemNames.packageLayout,
      lines: [
        ...pin('go.mod', [[1, 'module github.com/kernel/hypeman-go']]),
        ...pin('client.go', [[3, 'package hypeman']]),
      ],
    },
    pinNewClient(
      'HYPEMAN',
      [34, 39, 57],
      'func NewClient(opts ...option.RequestOption) (r Client) {',
    ),
    pinError(17, [17, 39, 47]),
    {
      item: goChecklistItemNames.withResponseInto,
      lines: pin('option/requestoption.go', [[225, withResponseIntoText]]),
    },
    {
      item: goChecklistItemNames.perCallOptions,
      lines: pin('health.go', [
        [
          36,
          'func (r *HealthService) Check(ctx context.Context, opts ...option.RequestOption) (res *HealthCheckResponse, err error) {',
        ],
      ]),
    },
  ],
  unwrittenRuntimeTests: [
    'internal/apiform/form_test.go',
    'internal/apijson/decodeparam_test.go',
    'internal/apijson/decoderesp_test.go',
    'internal/apijson/enum_test.go',
    'internal/apijson/json_test.go',
    'internal/apijson/port_test.go',
    'internal/apiquery/query_test.go',
    'internal/encoding/json/sentinel/sentinel_test.go',
    'packages/param/encoder_test.go',
    'packages/param/null_test.go',
    'packages/respjson/decoder_test.go',
  ],
};

/** OneBusAway go-sdk v1.16.0 (O, `f279718`): v1, built from its own config (reference-sdks-v2 §2). */
export const oneBusAwaySurface: IGoSurfaceFixture = {
  name: 'onebusaway-go',
  referenceDirectory: 'onebusaway-go-1.16.0',
  surface: GoSurface.v1,
  configPath: 'test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml',
  goTargetOverlay: null,
  checklist: [
    {
      item: goChecklistItemNames.packageLayout,
      lines: [
        ...pin('go.mod', [[1, 'module github.com/OneBusAway/go-sdk']]),
        ...pin('client.go', [[3, 'package onebusaway']]),
      ],
    },
    pinNewClient(
      'ONEBUSAWAY',
      [54, 59, 77],
      'func NewClient(opts ...option.RequestOption) (r *Client) {',
    ),
    pinError(10, [16, 42, 50]),
    {
      item: goChecklistItemNames.withResponseInto,
      lines: pin('option/requestoption.go', [[225, withResponseIntoText]]),
    },
    {
      item: goChecklistItemNames.perCallOptions,
      lines: pin('stop.go', [
        [
          38,
          'func (r *StopService) Get(ctx context.Context, stopID string, opts ...option.RequestOption) (res *StopGetResponse, err error) {',
        ],
      ]),
    },
  ],
  unwrittenRuntimeTests: [
    'internal/apiform/form_test.go',
    'internal/apijson/field_test.go',
    'internal/apijson/json_test.go',
    'internal/apijson/port_test.go',
    'internal/apiquery/query_test.go',
  ],
};

/**
 * anthropic-sdk-go v1.31.0 (A, `80df704`): v2, built from the Anthropic-spec config
 * (`test/parity/anthropic-0.85.0/stainless.yml`, the same `config_hash` as A per reference-sdks-v1),
 * with the `go` block task 629 cited from A (`compile.stainless.yml`), `enable_v2: true` among it.
 * Its build is refused, so it is owned by phase 3 (D112).
 */
export const anthropicSurface: IGoSurfaceFixture = {
  name: 'anthropic-sdk-go',
  referenceDirectory: 'anthropic-sdk-go-1.31.0',
  surface: GoSurface.v2,
  configPath: 'test/parity/anthropic-0.85.0/stainless.yml',
  goTargetOverlay: [
    '  go:',
    '    package_name: anthropic',
    '    module_path: github.com/anthropics/anthropic-sdk-go',
    '    options:',
    "      go_language_version: '1.23.0'",
    '      client_name: Client',
    '      enable_v2: true',
    '      escape_html_in_json: true',
  ].join('\n'),
  checklist: [
    {
      item: goChecklistItemNames.packageLayout,
      lines: [
        ...pin('go.mod', [[1, 'module github.com/anthropics/anthropic-sdk-go']]),
        ...pin('client.go', [[3, 'package anthropic']]),
      ],
    },
    pinNewClient(
      'ANTHROPIC',
      [32, 37, 50],
      'func NewClient(opts ...option.RequestOption) (r Client) {',
    ),
    pinError(17, [17, 46, 54]),
    {
      item: goChecklistItemNames.listAutoPaging,
      lines: pin('model.go', [
        [
          89,
          'func (r *ModelService) ListAutoPaging(ctx context.Context, params ModelListParams, opts ...option.RequestOption) *pagination.PageAutoPager[ModelInfo] {',
        ],
      ]),
    },
    {
      item: goChecklistItemNames.withResponseInto,
      lines: pin('option/requestoption.go', [[225, withResponseIntoText]]),
    },
    {
      item: goChecklistItemNames.perCallOptions,
      lines: pin('message.go', [
        [
          55,
          'func (r *MessageService) New(ctx context.Context, body MessageNewParams, opts ...option.RequestOption) (res *Message, err error) {',
        ],
      ]),
    },
  ],
  unwrittenRuntimeTests: [],
};

/**
 * knock-go v1.5.0 (K, `4b86a0d`): v1. Its config `knocklabs-docs-7f0146cf` matches K's
 * `config_hash`, but no spec revision reproduces K's `openapi_spec_hash` (reference-sdks-v2 §4,
 * tier D), so it pins no spec and is not built: only its cited lines are checked.
 */
export const knockSurface: IGoSurfaceFixture = {
  name: 'knock-go',
  referenceDirectory: 'knock-go-1.5.0',
  surface: GoSurface.v1,
  configPath: null,
  goTargetOverlay: null,
  checklist: [
    {
      item: goChecklistItemNames.packageLayout,
      lines: [
        ...pin('go.mod', [[1, 'module github.com/knocklabs/knock-go']]),
        ...pin('client.go', [[3, 'package knock']]),
      ],
    },
    pinNewClient(
      'KNOCK',
      [36, 41, 51],
      'func NewClient(opts ...option.RequestOption) (r *Client) {',
    ),
    pinError(9, [16, 42, 50]),
    {
      item: goChecklistItemNames.listAutoPaging,
      lines: pin('user.go', [
        [
          81,
          'func (r *UserService) ListAutoPaging(ctx context.Context, query UserListParams, opts ...option.RequestOption) *pagination.EntriesCursorAutoPager[User] {',
        ],
      ]),
    },
    {
      item: goChecklistItemNames.withResponseInto,
      lines: pin('option/requestoption.go', [[224, withResponseIntoText]]),
    },
    {
      item: goChecklistItemNames.perCallOptions,
      lines: pin('user.go', [
        [
          98,
          'func (r *UserService) Get(ctx context.Context, userID string, opts ...option.RequestOption) (res *User, err error) {',
        ],
      ]),
    },
  ],
  unwrittenRuntimeTests: [],
};

/** Every pinned SDK of the retargeted checklist: v2 first, then v1 (M5 design §4, F23-2). */
export const goSurfaceFixtures: readonly IGoSurfaceFixture[] = [
  hypemanSurface,
  anthropicSurface,
  oneBusAwaySurface,
  knockSurface,
];
