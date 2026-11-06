import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a `--scenario` pattern matches no conformance scenario (MB-14) (unconfirmed name).
 *
 * @remarks
 * Exit `2`, invalid usage: the pattern names nothing to run, so nothing was built. It supersedes the
 * M2a rule (harness task 18, OD-15) that reported an unknown scenario id in a failed report's
 * `unknownScenarioIds`.
 */
export class ScenarioPatternUnmatchedException extends DomainException {
  readonly code = 'scenarioPatternUnmatched';

  readonly exitCode = 2;

  /**
   * @param patterns - the patterns that matched nothing, each once, in the order given.
   */
  constructor(readonly patterns: readonly string[]) {
    super(
      `No conformance scenario matches ${patterns.map((pattern) => `'${pattern}'`).join(', ')}. A pattern is matched against <row>/<id> and <id>, and * matches any run of characters except /.`,
    );
  }
}
