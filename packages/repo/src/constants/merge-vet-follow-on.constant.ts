/**
 * The rules of a Python checker's follow-on errors (G2 round 2, fix round 1): what an unresolved
 * import makes unknown or untyped, matched on the rule the checker names at the end of the line,
 * never on the message. pyright's `reportUnknown*` and `reportUntyped*` (seeded pyright 1.1.399
 * prints `Type of "mark" is unknown (reportUnknownMemberType)` and `(reportUntypedFunctionDecorator)`
 * for `@pytest.mark` without pytest), and mypy's `[no-any-unimported]`. Stainlex's own list,
 * UNCONFIRMED against the checkers' documentation.
 */
export const followOnRulePattern =
  /(?:\((?:reportUnknown|reportUntyped)[A-Za-z]*\)|\[no-any-unimported\])$/u;

/**
 * The module an unresolved-import error names: pyright's `Import "x.y" could not be resolved` (with
 * or without `from source`), mypy's `module named "x.y"`, `Library stubs not installed for "x.y"` and
 * `Skipping analyzing "x.y"`. Stainlex's own reading, UNCONFIRMED against the checkers' documentation.
 */
export const unresolvedImportModulePattern =
  /(?:Import|module named|stubs not installed for|Skipping analyzing) "([^"]+)"/u;
