/** The file that holds the types of the methods that sit on the client (F6, `$client`). */
export const topLevelFilePath = 'src/resources/top-level.ts';

/**
 * Names the namespace a resource's module is imported as, AN's `<Resource>API` form: a parent
 * imports a child as `BatchesAPI`, and a file with a dual-mode method imports itself as
 * `MessagesAPI` (AN-M2b 10).
 *
 * @param className - the resource's class name, or `TopLevel` for `top-level.ts`, whose
 *   `TopLevelAPI` is UNCONFIRMED: no Stainless SDK shows a dual-mode client method.
 * @returns the namespace name.
 */
export const toModuleAlias = (className: string): string => `${className}API`;

/** The endpoint test file of the methods that sit on the client. */
export const topLevelTestFilePath = 'tests/api-resources/top-level.test.ts';

/** The file that re-exports every top-level resource, models-only file and top-level type. */
export const resourceIndexFilePath = 'src/resources/index.ts';

/**
 * The generated file of the SDK's page classes, one per pagination scheme (F13), which also
 * re-exports the runtime's `core/pagination`. The runtime owns `src/core/pagination.ts`, which
 * holds `AbstractPage` and `PagePromise` (ruling R25), so the classes go in `src/pagination.ts`,
 * the reference SDK's other public path for them (ruling T43-b): `<pkg>/pagination` offers both,
 * and `<pkg>/core/pagination` lacks the classes.
 */
export const paginationFilePath = 'src/pagination.ts';

/**
 * The file of a resource's Node WebSocket class, `<Resource>WS`, in the resource's directory
 * (`src/resources/<resource>/ws.ts`, MB-8; OA `resources/beta/responses/ws.ts`, WS-M2b 2).
 */
export const nodeWebSocketFileName = 'ws.ts';

/**
 * The file of a resource's browser WebSocket class, `<Resource>WebSocket`, beside the Node one
 * (`src/resources/<resource>/websocket.ts`, MB-8).
 */
export const browserWebSocketFileName = 'websocket.ts';
