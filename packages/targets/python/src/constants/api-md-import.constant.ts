/**
 * The longest line a `Types:` import in `api.md` keeps on one line; a longer one is wrapped in
 * parentheses, a name to a line. L keeps an import of 99 characters on one line (`L api.md@a345491`,
 * the longest of its single-line imports) and H wraps one of 101 (`H api.md:6@9be4f05`, its shortest
 * wrapped one), so the limit is 99 or 100. UNCONFIRMED: no pin shows a line of exactly 100.
 */
export const apiMdImportLineLimit = 100;
