/**
 * The longest line a `Types:` import in `api.md` keeps on one line; a longer one is wrapped in
 * parentheses, a name to a line. UNCONFIRMED: openai-python's `api.md` (`P api.md@03b3ec4`) never
 * wraps an import of 99 characters or fewer and always wraps one of 108 or more, so the limit
 * lies between them.
 */
export const apiMdImportLineLimit = 100;
