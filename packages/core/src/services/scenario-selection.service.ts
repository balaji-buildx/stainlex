import type { ContractRow, ILoadedScenario, IScenarioResult } from '@stainlex/conformance';

import { auditedContractRows } from '../constants/audited-contract-rows.constant.js';
import { ScenarioPatternUnmatchedException } from '../exceptions/scenario-pattern-unmatched.exception.js';

/** Every character a regular expression gives a meaning to, which a scenario pattern escapes. */
const regExpSyntaxCharacters = /[.*+?^${}()|[\]\\]/g;

/**
 * Chooses the conformance scenarios a run takes, and audits the contract rows an unfiltered run
 * leaves uncovered (MB-14).
 *
 * @remarks
 * Moved out of `ConformanceRunnerService` unchanged (M4 task 326), so the runner keeps to its size
 * budget as it gains built-binary drivers.
 */
export class ScenarioSelectionService {
  /**
   * The scenarios any pattern matches, in their path order (MB-14).
   *
   * @param scenarios - every loaded scenario.
   * @param scenarioPatterns - the `--scenario` patterns: each is matched against `<row>/<id>` and
   *   `<id>`, `*` matching any run of characters except `/`.
   * @returns the matched scenarios, each once.
   * @throws ScenarioPatternUnmatchedException naming every pattern that matched nothing, each once,
   *   in the order given.
   */
  selectScenarios(
    scenarios: readonly ILoadedScenario[],
    scenarioPatterns: readonly string[],
  ): ILoadedScenario[] {
    // Keyed by pattern in the order given, so a repeated pattern is matched and reported once.
    const expressionsByPattern = new Map(
      scenarioPatterns.map((pattern): [string, RegExp] => [
        pattern,
        this.toPatternExpression(pattern),
      ]),
    );
    const isMatched = (expression: RegExp, loaded: ILoadedScenario): boolean =>
      expression.test(`${loaded.row}/${loaded.id}`) || expression.test(loaded.id);
    const unmatchedPatterns = [...expressionsByPattern]
      .filter(([, expression]) => !scenarios.some((loaded) => isMatched(expression, loaded)))
      .map(([pattern]) => pattern);
    if (unmatchedPatterns.length > 0) {
      throw new ScenarioPatternUnmatchedException(unmatchedPatterns);
    }
    const expressions = [...expressionsByPattern.values()];
    return scenarios.filter((loaded) =>
      expressions.some((expression) => isMatched(expression, loaded)),
    );
  }

  /**
   * The audited rows with no passing result, in `ContractRow` order (MB-14).
   *
   * @param results - the run's results.
   * @returns the rows of `auditedContractRows` that no passing result covers.
   */
  listUncoveredRows(results: readonly IScenarioResult[]): ContractRow[] {
    const coveredRows = new Set(results.filter(({ isPassed }) => isPassed).map(({ row }) => row));
    return auditedContractRows.filter((row) => !coveredRows.has(row));
  }

  /**
   * The whole-string expression of one pattern: every character literal except `*`, which matches
   * any run of characters except `/`.
   */
  private toPatternExpression(pattern: string): RegExp {
    const literalParts = pattern
      .split('*')
      .map((part) => part.replace(regExpSyntaxCharacters, '\\$&'));
    return new RegExp(`^${literalParts.join('[^/]*')}$`);
  }
}
