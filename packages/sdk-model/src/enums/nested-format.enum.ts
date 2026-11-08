/**
 * How the SDK writes a nested object into a query string: `query_settings.nested_format` (F19
 * contract 2). The values and the default, `brackets`, are the config reference's
 * (`config-reference-client-and-runtime.md`, CR:114-115).
 */
export enum NestedFormat {
  /** One pair per member, the member's name in brackets: `filter[status]=open`. The default. */
  brackets = 'brackets',
  /** One pair per member, the member's name after a dot: `filter.status=open`. */
  dots = 'dots',
}
