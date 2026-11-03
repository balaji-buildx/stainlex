/**
 * The page type of a pagination scheme (F13), from its `type`. The values are the config's
 * spellings, in the config reference's order; `paginationTypes` in `@stainlex/config` lists the
 * same six, and a test keeps the two equal. They cannot be one declaration: the config package sits
 * below the SDK model and cannot import this enum, and an enum cannot be built from a list.
 */
export enum PaginationKind {
  /** The response's cursor field is sent back as a request parameter. */
  cursor = 'cursor',
  /** The last (or first) item's ID is sent back as a request parameter. */
  cursorId = 'cursor_id',
  /** The response names the next page's URL, in a field or a header. */
  cursorUrl = 'cursor_url',
  /** The request's offset advances by the items received. */
  offset = 'offset',
  /** The request's page number advances by one. */
  pageNumber = 'page_number',
  /** A single page that never has a next one (UNCONFIRMED, D18). */
  fakePage = 'fake_page',
}
