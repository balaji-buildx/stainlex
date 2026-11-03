/** The file that holds the types of the methods that sit on the client (F6, `$client`). */
export const topLevelFilePath = 'src/resources/top-level.ts';

/** The endpoint test file of the methods that sit on the client. */
export const topLevelTestFilePath = 'tests/api-resources/top-level.test.ts';

/** The file that re-exports every top-level resource, models-only file and top-level type. */
export const resourceIndexFilePath = 'src/resources/index.ts';

/**
 * The generated file of the SDK's page classes, one per pagination scheme (F13). The runtime owns
 * `src/core/pagination.ts`, which holds `AbstractPage` and `PagePromise` (ruling R25), so the
 * classes built from the config live beside the client instead (UNCONFIRMED, D38: the reference SDK
 * writes them into `core/pagination.ts`, and its `src/pagination.ts` is a deprecated re-export).
 */
export const pagesFilePath = 'src/pages.ts';

/** The runtime file of the page machinery, which ships only in an SDK with a pagination scheme. */
export const paginationRuntimeFilePath = 'core/pagination.ts';
