import type { ISurfaceClientLines } from '../interfaces/i-surface-client-lines.js';
import type { ISurfaceChecklistItem } from '../interfaces/i-surface-checklist-item.js';
import type { ISurfaceFixture } from '../interfaces/i-surface-fixture.js';
import type { ISurfacePinnedLine } from '../interfaces/i-surface-pinned-line.js';

/** The checklist items of F22 acceptance 2, as the test titles name them. */
export const checklistItemNames = {
  clients: 'Client and AsyncClient, and the named client',
  apiKey: '<PREFIX>_API_KEY',
  wrappers: '.with_raw_response and .with_streaming_response',
  withOptions: 'with_options',
  requestArguments: 'the extra_headers, extra_query, extra_body and timeout keyword arguments',
  autoPaging: 'auto-paging iteration',
} as const;

/**
 * Builds the pinned lines of one file.
 *
 * @param path - the file below `src/<pkg>/`.
 * @param entries - each line number with its text.
 * @returns the pinned lines.
 */
function pin(
  path: string,
  entries: ReadonlyArray<readonly [number, string]>,
): ISurfacePinnedLine[] {
  return entries.map(([line, text]) => ({ path, line, text }));
}

/** The four request-option keyword arguments every generated method ends with. */
const requestArgumentTexts = [
  'extra_headers: Headers | None = None,',
  'extra_query: Query | None = None,',
  'extra_body: Body | None = None,',
  'timeout: float | httpx.Timeout | None | NotGiven = not_given,',
] as const;

/**
 * Pins the four request-option keyword arguments, on consecutive lines from `firstLine`.
 *
 * @param path - the resource module below `src/<pkg>/`.
 * @param firstLine - the line of `extra_headers`.
 * @returns the pinned lines.
 */
function pinRequestArguments(path: string, firstLine: number): ISurfacePinnedLine[] {
  return pin(
    path,
    requestArgumentTexts.map((text, index) => [firstLine + index, text] as const),
  );
}

/**
 * Pins a resource module's two wrapper properties, sync then async.
 *
 * @param resource - the resource module's name, such as `embeddings`.
 * @param className - the resource's class stem, such as `Embeddings`.
 * @param lines - the sync raw, sync streaming, async raw and async streaming lines.
 * @returns the pinned lines.
 */
function pinResourceWrappers(
  resource: string,
  className: string,
  lines: readonly [number, number, number, number],
): ISurfacePinnedLine[] {
  const [syncRaw, syncStreaming, asyncRaw, asyncStreaming] = lines;
  return pin(`resources/${resource}.py`, [
    [syncRaw, `def with_raw_response(self) -> ${className}ResourceWithRawResponse:`],
    [
      syncStreaming,
      `def with_streaming_response(self) -> ${className}ResourceWithStreamingResponse:`,
    ],
    [asyncRaw, `def with_raw_response(self) -> Async${className}ResourceWithRawResponse:`],
    [
      asyncStreaming,
      `def with_streaming_response(self) -> Async${className}ResourceWithStreamingResponse:`,
    ],
  ]);
}

/**
 * Builds the client-level checklist items of one pinned `_client.py`.
 *
 * @param client - the client's name and the line of each item.
 * @returns the four client-level items.
 */
function pinClientItems(client: ISurfaceClientLines): ISurfaceChecklistItem[] {
  const { name, prefix, classes, apiKey, wrappers, withOptions } = client;
  const environment = `api_key = os.environ.get("${prefix}_API_KEY")`;
  return [
    {
      item: checklistItemNames.clients,
      lines: pin('_client.py', [
        [classes[0], `class ${name}(SyncAPIClient):`],
        [classes[1], `class Async${name}(AsyncAPIClient):`],
        [classes[2], `Client = ${name}`],
        [classes[3], `AsyncClient = Async${name}`],
      ]),
    },
    {
      item: checklistItemNames.apiKey,
      lines: pin(
        '_client.py',
        apiKey.map((line) => [line, environment]),
      ),
    },
    {
      item: checklistItemNames.wrappers,
      lines: pin('_client.py', [
        [wrappers[0], `def with_raw_response(self) -> ${name}WithRawResponse:`],
        [wrappers[1], `def with_streaming_response(self) -> ${name}WithStreamedResponse:`],
        [wrappers[2], `def with_raw_response(self) -> Async${name}WithRawResponse:`],
        [wrappers[3], `def with_streaming_response(self) -> Async${name}WithStreamedResponse:`],
      ]),
    },
    {
      item: checklistItemNames.withOptions,
      lines: pin(
        '_client.py',
        withOptions.map((line) => [line, 'with_options = copy']),
      ),
    },
  ];
}

/**
 * Pins the auto-paging base of `_base_client.py`: `BaseSyncPage`, whose `__iter__` walks every
 * item of every page.
 *
 * @param syncClass - the class line.
 * @param syncIter - the `__iter__` line.
 * @returns the pinned lines.
 */
function pinPageBase(syncClass: number, syncIter: number): ISurfacePinnedLine[] {
  return pin('_base_client.py', [
    [syncClass, 'class BaseSyncPage(BasePage[_T], Generic[_T]):'],
    [syncIter, 'def __iter__(self) -> Iterator[_T]:  # type: ignore'],
  ]);
}

/**
 * isaacus-python v0.16.0 (`I`, `@12b6674`) against `test/fixtures/config/real/isaacus-dev-openapi`.
 * The three resources with sub-resources are refused, so the recorded reduction drops them, and
 * `enrichments` with them: its response imports `types/ilgs/v1/document.py`
 * (`I types/enrichment_response.py:6@12b6674`), which stainlex cannot write while `ilgs` is refused.
 * The pinned SDK is a Rye-vintage stock SDK without `_utils/_path.py`, which A and O carry.
 */
export const isaacusSurface: ISurfaceFixture = {
  name: 'isaacus',
  referenceDirectory: 'isaacus-python-12b6674c',
  configPath: 'test/fixtures/config/real/isaacus-dev-openapi/stainless.yml',
  pythonTargetOverlay: null,
  packageName: 'isaacus',
  droppedResources: ['classifications', 'extractions', 'ilgs', 'enrichments'],
  removedModules: [
    'resources/classifications/__init__.py',
    'resources/classifications/classifications.py',
    'resources/classifications/universal.py',
    'resources/enrichments.py',
    'resources/extractions/__init__.py',
    'resources/extractions/extractions.py',
    'resources/extractions/qa.py',
    'types/classifications/__init__.py',
    'types/classifications/universal/__init__.py',
    'types/classifications/universal/universal_classification_response.py',
    'types/classifications/universal/universal_create_params.py',
    'types/enrichment_create_params.py',
    'types/enrichment_response.py',
    'types/extractions/__init__.py',
    'types/extractions/qa/__init__.py',
    'types/extractions/qa/answer_extraction_response.py',
    'types/extractions/qa/qa_create_params.py',
    'types/ilgs/__init__.py',
    'types/ilgs/v1/__init__.py',
    ...[
      'crossreference',
      'date',
      'document',
      'email',
      'external_document',
      'id_number',
      'location',
      'person',
      'phone_number',
      'quote',
      'segment',
      'span',
      'term',
      'website',
    ].map((name) => `types/ilgs/v1/${name}.py`),
  ],
  runtimeVintageModules: ['_utils/_path.py'],
  checklist: [
    ...pinClientItems({
      name: 'Isaacus',
      prefix: 'ISAACUS',
      classes: [44, 242, 588, 590],
      apiKey: [76, 274],
      wrappers: [130, 134, 328, 332],
      withOptions: [206, 404],
    }),
    {
      item: checklistItemNames.wrappers,
      lines: [
        ...pinResourceWrappers('embeddings', 'Embeddings', [29, 39, 122, 132]),
        ...pinResourceWrappers('rerankings', 'Rerankings', [29, 39, 140, 150]),
      ],
    },
    {
      item: checklistItemNames.requestArguments,
      lines: pinRequestArguments('resources/embeddings.py', 57),
    },
    { item: checklistItemNames.autoPaging, lines: pinPageBase(230, 254) },
  ],
};

/**
 * OneBusAway python-sdk v1.31.0 (`O`, `@b90fe1f`) against
 * `test/fixtures/config/real/OneBusAway-sdk-config`. Every resource is refused, and an SDK with no
 * method is not built (`NoHTTPMethodFound`), so no reduction is written.
 */
export const oneBusAwaySurface: ISurfaceFixture = {
  name: 'onebusaway',
  referenceDirectory: 'onebusaway-python-1.31.0',
  configPath: 'test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml',
  pythonTargetOverlay: null,
  packageName: 'onebusaway',
  droppedResources: null,
  removedModules: [],
  runtimeVintageModules: [],
  checklist: [
    ...pinClientItems({
      name: 'OnebusawaySDK',
      prefix: 'ONEBUSAWAY',
      classes: [114, 476, 1590, 1592],
      apiKey: [146, 508],
      wrappers: [353, 357, 715, 719],
      withOptions: [437, 799],
    }),
    {
      item: checklistItemNames.requestArguments,
      lines: pinRequestArguments('resources/agency.py', 49),
    },
    { item: checklistItemNames.autoPaging, lines: pinPageBase(230, 254) },
  ],
};

/**
 * anthropic-sdk-python v0.90.0 (`A`, `@40155da`) against the Anthropic-spec SDK: the pinned spec
 * `04225437…` with the derived config of `test/parity/anthropic-0.85.0/stainless.yml` and a
 * `targets.python` overlay, as task 427 builds it. Every resource is refused, so none is written.
 */
export const anthropicSurface: ISurfaceFixture = {
  name: 'anthropic',
  referenceDirectory: 'anthropic-sdk-python-0.90.0',
  configPath: 'test/parity/anthropic-0.85.0/stainless.yml',
  pythonTargetOverlay: '{ package_name: anthropic }',
  packageName: 'anthropic',
  droppedResources: null,
  removedModules: [],
  runtimeVintageModules: [],
  checklist: [
    ...pinClientItems({
      name: 'Anthropic',
      prefix: 'ANTHROPIC',
      classes: [53, 293, 657, 659],
      apiKey: [93, 333],
      wrappers: [143, 147, 383, 387],
      withOptions: [251, 491],
    }),
    {
      item: checklistItemNames.requestArguments,
      lines: pinRequestArguments('resources/models.py', 98),
    },
    {
      item: checklistItemNames.autoPaging,
      lines: [
        ...pinPageBase(235, 259),
        ...pin('pagination.py', [
          [13, 'class SyncPage(BaseSyncPage[_T], BasePage[_T], Generic[_T]):'],
        ]),
        ...pin('resources/models.py', [[102, ') -> SyncPage[ModelInfo]:']]),
      ],
    },
  ],
};

/** The three checklist SDKs, in the order the brief names them. */
export const surfaceFixtures: readonly ISurfaceFixture[] = [
  anthropicSurface,
  isaacusSurface,
  oneBusAwaySurface,
];

/**
 * The F22 reason of each refusal the full configs meet, keyed by the reason the writer gives (the
 * last `: ` segment of a refusal). The F22 surface page (`wiki/02-spec/f22-python-surface.md`)
 * carries each with its pinned evidence; a refusal with no entry fails the ledger.
 */
export const refusalReasons: ReadonlyMap<string, string> = new Map([
  [
    'sub-resources',
    'not yet written: nested resources/<name>/ packages (I resources/classifications/universal.py:27@12b6674)',
  ],
  [
    'a model declared by a sub-resource',
    'not yet written: nested types/<name>/ packages (I types/classifications/universal/universal_classification_response.py:77@12b6674)',
  ],
  [
    'sent beside its scheme',
    'not yet written: a key both the scheme and send_as_query_param send (O _client.py:381-386@b90fe1f sends it once)',
  ],
  [
    'a response that is not a declared model',
    'not yet written: a generated response model (O resources/current_time.py:51,58@b90fe1f)',
  ],
  [
    'a name that is no snake_case Python identifier',
    'not yet written: the snake_case rename of a camelCase name (O resources/agency.py:45, resources/stops_for_location.py:48,94@b90fe1f)',
  ],
  [
    'sent by the client',
    'not yet written: leaving out a header the client sends (A resources/models.py:89-101, _client.py:180@40155da)',
  ],
  [
    'an alias of inline objects',
    'not yet written: a union alias of inline objects (A types/content_block.py:22@40155da)',
  ],
  [
    'a list param of union items',
    'not yet written: a params twin of a list of union items (A types/content_block_source_param.py:13@40155da)',
  ],
  [
    'naming overrides',
    'not yet written: a model renamed by the config (A types/__init__.py:121,143@40155da)',
  ],
  [
    'an object with no properties, or with properties and a map',
    'not yet written: a typed-or-map params alias (A types/tool_param.py:15-30@40155da)',
  ],
]);
