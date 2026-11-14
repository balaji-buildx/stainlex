import { observedPythonMinors } from '../constants/package-tooling.constant.js';

/** A bound's comparison, by its operator. */
const boundChecks: ReadonlyMap<string, (minor: number, bound: number) => boolean> = new Map([
  ['>=', (minor: number, bound: number): boolean => minor >= bound],
  ['>', (minor: number, bound: number): boolean => minor > bound],
  ['<=', (minor: number, bound: number): boolean => minor <= bound],
  ['<', (minor: number, bound: number): boolean => minor < bound],
]);

/** One clause of a `requires-python` range: an operator and a `3.<minor>[.<patch>]` version. */
const clausePattern = /^(>=|>|<=|<)\s*3\.(\d+)(?:\.\d+)?$/;

/**
 * Reads `targets.python.options.python_version_range`, a PEP 440 range such as `>= 3.9`, as the Python
 * minor versions it admits among the observed ones.
 *
 * @remarks
 * The range itself is written to `requires-python` verbatim; this service only narrows what is derived
 * from it: the classifiers, the pyright and ruff targets and `.python-version`. openai-python shows the
 * derivation: `>= 3.10` lists 3.10 to 3.14 and targets `3.10` / `py310`
 * (`P pyproject.toml:22-30,173,257@5e36cd3`). Only `>=`, `>`, `<=` and `<` clauses are read. A clause
 * in any other form (`~=`, `==`, `!=`) filters nothing, which is UNCONFIRMED: no reference uses one.
 */
export class PythonVersionRangeService {
  /**
   * Lists the observed minors a range admits.
   *
   * @param range - the range, as `requires-python` is written.
   * @returns the minors, ascending.
   */
  listSupportedMinors(range: string): number[] {
    const bounds = range.split(',').flatMap((clause) => {
      const match = clausePattern.exec(clause.trim());
      return match?.[1] === undefined || match[2] === undefined
        ? []
        : [{ operator: match[1], bound: Number(match[2]) }];
    });
    return observedPythonMinors.filter((minor) =>
      bounds.every(({ operator, bound }) => boundChecks.get(operator)?.(minor, bound) ?? true),
    );
  }

  /**
   * Finds the lowest minor a range admits.
   *
   * @param range - the range.
   * @returns the lowest admitted minor, or the lowest observed one when the range admits none.
   */
  findLowestMinor(range: string): number {
    const [lowestAdmitted] = this.listSupportedMinors(range);
    return lowestAdmitted ?? observedPythonMinors[0] ?? 9;
  }
}
