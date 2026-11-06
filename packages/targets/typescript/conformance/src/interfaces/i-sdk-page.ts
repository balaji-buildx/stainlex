import type { JsonValue } from './i-json-value';

/**
 * A page of a paginated list, as the runtime's `AbstractPage` exposes it to the driver. Unconfirmed name.
 */
export interface ISdkPage {
  /** The items of this page. */
  getPaginatedItems(): readonly JsonValue[];
  /** Whether another page follows. */
  hasNextPage(): boolean;
  /** Fetches the next page. */
  getNextPage(): Promise<unknown>;
}
