import type { IOpenApiPathItem } from '@stainlex/openapi';

/** The keys of a path item that hold an operation, one per HTTP method. */
export type OperationMethod = Exclude<keyof IOpenApiPathItem, 'parameters'>;

/**
 * The order `init` walks the methods of one path in: `get`, `put`, `post`, `delete`, `options`,
 * `head`, `patch`, `trace` (M7 design, section 3.1, determinism).
 *
 * @remarks
 * Typed here so a path item can be indexed without a cast. The same order is the OpenAPI package's
 * `pathItemMethods`, which is a plain `string[]` and so cannot index a path item.
 */
export const operationMethodOrder: readonly OperationMethod[] = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
];
