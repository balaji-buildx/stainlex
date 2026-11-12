/**
 * The first-line `yaml-language-server` comment (F2). Group 1 is everything before the schema
 * reference, group 2 the reference.
 */
export const schemaCommentPattern = /^(#\s*yaml-language-server:\s*\$schema=)(\S+)[ \t]*$/u;

/**
 * The tails of the two Stainless schema URLs a config's comment may point at; both are dead
 * (compatibility mode §2, F2). A reference that contains either is rewritten.
 */
export const stainlessSchemaReferenceTails: readonly string[] = [
  'app.stainless.com/config.schema.json',
  'app.stainlessapi.com/config-internal.schema.json',
];

/**
 * What `--write` points the comment at: a file under `.stainlex`, which
 * `stainlex schema > .stainlex/config.schema.json` creates.
 *
 * @remarks
 * UNCONFIRMED: no page names the reference stainlex's own configs should carry. It is a relative
 * path so that nothing fetches a network address (P8).
 */
export const stainlexSchemaReference = '.stainlex/config.schema.json';
