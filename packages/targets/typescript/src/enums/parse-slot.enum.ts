/**
 * The named slots of the response-parsing template, `runtime/src/internal/parse.ts`: its own slot
 * set, apart from `ClientBaseSlot` (ruling 21-a). Both blocks are kept in an SDK with a pagination
 * scheme, which ships `core/pagination.ts`; in one with none they drop the page type, as that file
 * does not ship (H and I ship no `core/pagination.ts`, H-M7 11). Filled by
 * `ClientBaseTemplateService.fillParseTemplate`. Unconfirmed name.
 */
export enum ParseSlot {
  /** Block: the type-only import of `AbstractPage` from `core/pagination`. */
  pageImport = 'pageImport',
  /** Block: the line of `WithRequestID` that leaves an array, a `Response` and a page as they are. */
  pageExclusion = 'pageExclusion',
}
