/** Where a group of pagination fragments sits, while a scheme's `request` or `response` is read (F13). */
export interface IPaginationFragmentScope {
  /** The config key that holds the fragments by wire name, for example `pagination[0].response`. */
  tokens: readonly string[];
  /** The wire names from the body (or the item) down to the holder; empty at the top. */
  path: readonly string[];
  /** Whether the fragments describe each item's fields rather than the page's. */
  isItemField: boolean;
}
