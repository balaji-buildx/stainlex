/**
 * The SDK-wide facts that decide which optional runtime files ship, beside the WebSocket runtime and
 * the OAuth2 token manager.
 */
export interface IRuntimeShipping {
  /** Whether the SDK has `enable_treeshaking` on, so `tree-shakable.ts` ships. */
  isTreeShakable: boolean;
  /** Whether the SDK has a pagination scheme, so `core/pagination.ts` ships (H-M7 11). */
  isPaged: boolean;
}
