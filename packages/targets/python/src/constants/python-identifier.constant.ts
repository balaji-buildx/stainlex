import type { IPythonTargetModel } from '@stainlex/sdk-model';
import { DiagnosticSeverity, type ITargetWarning } from '@stainlex/writer-kit';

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
 * Lists the `Python/PackageNameNotAllowed` Error (diagnostics catalogue: "The Python package name is
 * invalid") of a package name that is set and not writable (`isWritablePythonName`), which
 * `PythonUnwritableShapeFinder` refuses beside it (task 432-C). stainlex reads "invalid" as no
 * snake_case identifier Python imports as it is (UNCONFIRMED). It has no spec node, so core locates it
 * at `targets.python`.
 *
 * @param pythonTarget - the Python target, or `null` when it is absent.
 * @returns the Error, or none for an unset or writable name.
 */
export function listPackageNameErrors(pythonTarget: IPythonTargetModel | null): ITargetWarning[] {
  const packageName = pythonTarget?.packageName;
  if (packageName === undefined || isWritablePythonName(packageName)) {
    return [];
  }
  return [
    {
      code: 'Python/PackageNameNotAllowed',
      severity: DiagnosticSeverity.error,
      specPointer: null,
      description: `package ${packageName}: targets.python.package_name is no snake_case Python identifier, so the package is not written`,
    },
  ];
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
 * Splits the leading run of initialisms off one word of a PascalCase name, longest initialism first,
 * where a capital starts what follows: `URLPDFSource` is `URL`, `PDF`, `Source`.
 *
 * @param word - one word of a PascalCase name, split at its lower-to-upper boundaries.
 * @param initialisms - the casing's initialisms, upper-case.
 * @returns the word's parts; the word itself when it starts with no initialism so followed.
 */
function splitInitialismRun(word: string, initialisms: readonly string[]): string[] {
  const leading = initialisms
    .filter(
      (initialism) => word.startsWith(initialism) && /^[A-Z]/.test(word.slice(initialism.length)),
    )
    .reduce(
      (longest, initialism) => (initialism.length > longest.length ? initialism : longest),
      '',
    );
  return leading === ''
    ? [word]
    : [leading, ...splitInitialismRun(word.slice(leading.length), initialisms)];
}

/**
 * Splits a PascalCase type name into snake_case words, as a module name: at each lower-to-upper
 * boundary, then each run of the casing's initialisms into its initialisms. I writes `IDNumber` in
 * `id_number.py` and `QACreateParams` in `qa_create_params.py`
 * (`I types/ilgs/v1/id_number.py:11`, `types/extractions/qa/qa_create_params.py:13@12b6674`); A
 * writes `URLPDFSourceParam` in `url_pdf_source_param.py` (`A types/url_pdf_source_param.py:10@40155da`).
 *
 * @remarks
 * A plural initialism stays one word, as O writes `StopIDsForAgencyListResponse` in
 * `stop_ids_for_agency_list_response.py` (`O types/stop_ids_for_agency_list_response.py:22@b90fe1f`).
 * A capital run that is no run of initialisms stays one word (`ABCThing` is `abcthing`): no pinned
 * SDK shows one (UNCONFIRMED).
 *
 * @param typeName - a PascalCase type name, such as `URLPDFSource`.
 * @param initialisms - the casing's initialisms, lower-case (`ICasingModel.initialisms`).
 * @returns the snake_case name, such as `url_pdf_source`.
 */
export function toSnakeCaseByInitialisms(typeName: string, initialisms: readonly string[]): string {
  const upperInitialisms = initialisms.map((initialism) => initialism.toUpperCase());
  return typeName
    .replace(wordBoundaryPattern, '$1_$2')
    .split('_')
    .flatMap((word) => splitInitialismRun(word, upperInitialisms))
    .join('_')
    .toLowerCase();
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
