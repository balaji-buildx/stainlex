/**
 * The named slots of the query template, `runtime/src/internal/utils/query.ts`: its own slot set,
 * apart from `ClientBaseSlot` (task 48, ruling 21-a). Both are value slots in `queryFormat`, filled
 * from the SDK model's `querySettings` (F19). Unconfirmed name.
 */
export enum QueryFormatSlot {
  /** Value: `queryFormat.arrayFormat`, from `querySettings.arrayFormat`. */
  queryArrayFormat = 'queryArrayFormat',
  /** Value: `queryFormat.nestedFormat`, from `querySettings.nestedFormat`. */
  queryNestedFormat = 'queryNestedFormat',
}
