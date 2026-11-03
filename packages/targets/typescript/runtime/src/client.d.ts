import type { AbstractPage, PageConstructor, PagePromise } from './core/pagination';
import type { FinalRequestOptions } from './internal/request-options';

/**
 * A typecheck-only stand-in for the generated `src/client.ts`, which does not exist in this tree.
 *
 * `core/resource.ts` types its client as the generated client class, exactly as a Stainless SDK does,
 * so `../client` has to resolve when the runtime is checked on its own. The target writer never copies
 * this file into an SDK, and renames `StainlexClient` to the SDK's client class in every file it does
 * copy. The generated client has `requestAPIList` exactly when the SDK has a pagination scheme, which
 * is also exactly when `core/pagination.ts` ships.
 */
export declare class StainlexClient {
  requestAPIList<Item = unknown, PageClass extends AbstractPage<Item> = AbstractPage<Item>>(
    Page: PageConstructor<PageClass>,
    options: FinalRequestOptions,
  ): PagePromise<PageClass, Item>;
}
