/**
 * The fields of a multipart part that a value matcher checks, in the order they are checked and
 * reported (M2b task 64). Shared by the consistency check, which compiles their patterns, and the
 * comparison, which evaluates them.
 */
export const partMatcherFields = ['filename', 'contentType'] as const;
