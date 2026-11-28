import type { ISurfaceChecklistItem } from '../interfaces/i-surface-checklist-item.js';
import type { ISurfaceClientLines } from '../interfaces/i-surface-client-lines.js';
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
export function pin(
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
export function pinRequestArguments(path: string, firstLine: number): ISurfacePinnedLine[] {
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
export function pinResourceWrappers(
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
export function pinClientItems(client: ISurfaceClientLines): ISurfaceChecklistItem[] {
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
export function pinPageBase(syncClass: number, syncIter: number): ISurfacePinnedLine[] {
  return pin('_base_client.py', [
    [syncClass, 'class BaseSyncPage(BasePage[_T], Generic[_T]):'],
    [syncIter, 'def __iter__(self) -> Iterator[_T]:  # type: ignore'],
  ]);
}
