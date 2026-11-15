import { pythonKeywords } from './python-keywords.constant.js';

/** A snake_case Python identifier: what a config or wire name is written as. */
const snakeCaseIdentifierPattern = /^[a-z_][a-z0-9_]*$/;

/** Where a lower-case letter or digit meets a capital: a word boundary of a camelCase name. */
const wordBoundaryPattern = /([a-z0-9])([A-Z])/g;

/**
 * The characters of a wire name that cannot be part of a Python name, each written as `_`
 * (`git.commit.id.describe-short` is `git_commit_id_describe_short`,
 * O types/config_retrieve_response.py:42@b90fe1f).
 */
const nameSeparatorPattern = /[.-]/g;

/**
 * Says whether a name can be written into Python source as it is: a snake_case identifier that is no
 * keyword. A name that is not one is refused rather than renamed, unless the name is cased first
 * ({@link toPythonName}).
 *
 * @param name - a config or wire name, or the Python name cased from one.
 * @returns `true` when it is written unchanged.
 */
export function isWritablePythonName(name: string): boolean {
  return snakeCaseIdentifierPattern.test(name) && !pythonKeywords.includes(name);
}

/**
 * Splits a camelCase or PascalCase name at its word boundaries and joins it in snake_case.
 *
 * @param name - a name, such as `CardDetail` or `agencyID`.
 * @returns the snake_case name, such as `card_detail` or `agency_id`.
 */
export function toSnakeCase(name: string): string {
  return name.replace(wordBoundaryPattern, '$1_$2').toLowerCase();
}

/**
 * Cases a config or wire name as Python writes it: snake_case, each dot or hyphen as `_`. O writes a
 * camelCase path parameter as `agency_id` (`O resources/agency.py:45,69@b90fe1f`), a camelCase query
 * parameter as `lat_span` (`O resources/stops_for_location.py:48,94@b90fe1f`) and the `trip-details`
 * resource as `trip_details` (`O _client.py:299@b90fe1f`).
 *
 * @remarks
 * A keyword is returned as it is, so {@link isWritablePythonName} still refuses it: the trailing
 * underscore of a keyword argument is UNCONFIRMED (`PythonNamingService.toMemberName`).
 *
 * @param name - a config or wire name.
 * @returns the Python name.
 */
export function toPythonName(name: string): string {
  return toSnakeCase(name).replace(nameSeparatorPattern, '_');
}
