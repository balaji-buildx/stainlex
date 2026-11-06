import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import { SuppressionKind } from '../enums/suppression-kind.enum.js';
import type { IDiagnostic } from '../interfaces/i-diagnostic.js';
import type { IDiagnosticDefinition } from '../interfaces/i-diagnostic-definition.js';
import type { ISuppressionRule } from '../interfaces/i-suppression-rule.js';
import type { ISuppressionScope } from '../interfaces/i-suppression-scope.js';
import { DiagnosticCollector } from './diagnostic-collector.service.js';

/** A spec JSON pointer starts with this; a config key path never does. */
const jsonPointerPrefix = '/';

/**
 * Applies the `diagnostics.ignored` rules to a run's final diagnostics (F4, P6).
 *
 * @remarks
 * - Suppression is explicit and runs once, over the final list, before `--fail-on`.
 * - A Fatal is never suppressed, whatever the rules say.
 * - A rule that matches nothing is reported as `Config/UnusedIgnore`, so stale ignores surface.
 */
export class DiagnosticSuppressionService {
  /**
   * @param catalogue - every code that may be raised, so the result is re-sorted by a collector.
   */
  constructor(private readonly catalogue: readonly IDiagnosticDefinition[]) {}

  /**
   * Removes the suppressed diagnostics and adds a note for every rule that matched nothing.
   *
   * @param diagnostics - the run's diagnostics.
   * @param rules - the rules read from the config.
   * @param scope - what the run reached.
   * @returns the kept diagnostics and the stale-rule notes, in output order.
   */
  apply(
    diagnostics: readonly IDiagnostic[],
    rules: readonly ISuppressionRule[],
    scope: ISuppressionScope,
  ): IDiagnostic[] {
    const matchedRules = new Set<ISuppressionRule>();
    const collector = new DiagnosticCollector(this.catalogue);
    for (const diagnostic of diagnostics) {
      const matching = rules.filter((rule) => this.isMatch(rule, diagnostic));
      if (matching.length === 0 || diagnostic.severity === DiagnosticSeverity.fatal) {
        collector.add(diagnostic);
      }
      if (diagnostic.severity !== DiagnosticSeverity.fatal) {
        matching.forEach((rule) => matchedRules.add(rule));
      }
    }
    if (scope.reportsUnused) {
      rules
        .filter((rule) => !matchedRules.has(rule) && !scope.unreachedCodes.includes(rule.code))
        .forEach((rule) => collector.add(this.buildUnusedIgnore(rule)));
    }
    return [...collector.list()];
  }

  private isMatch(rule: ISuppressionRule, diagnostic: IDiagnostic): boolean {
    return (
      rule.code === diagnostic.code &&
      (rule.target === null || diagnostic.target === rule.target) &&
      this.isAtPlace(rule, diagnostic)
    );
  }

  /** Tells whether the diagnostic is where the rule's kind says. */
  private isAtPlace(rule: ISuppressionRule, diagnostic: IDiagnostic): boolean {
    if (rule.kind === SuppressionKind.everywhere || rule.value === null) {
      return true;
    }
    if (rule.kind === SuppressionKind.target) {
      return diagnostic.target === rule.value;
    }
    return rule.value.startsWith(jsonPointerPrefix)
      ? this.isWithin(diagnostic.location.spec?.jsonPointer, rule.value, jsonPointerPrefix)
      : this.isWithinKeyPath(diagnostic.location.config?.keyPath, rule.value);
  }

  /** Tells whether a pointer is the ancestor or a descendant-or-equal of the rule's pointer. */
  private isWithin(candidate: string | undefined, ancestor: string, separator: string): boolean {
    return (
      candidate !== undefined &&
      (candidate === ancestor || candidate.startsWith(ancestor + separator))
    );
  }

  /** A key path descends through `.name` or `[n]`, so either follows the ancestor. */
  private isWithinKeyPath(candidate: string | undefined, ancestor: string): boolean {
    return this.isWithin(candidate, ancestor, '.') || this.isWithin(candidate, ancestor, '[');
  }

  private buildUnusedIgnore(rule: ISuppressionRule): IDiagnostic {
    return {
      code: 'Config/UnusedIgnore',
      severity: DiagnosticSeverity.note,
      message: `The diagnostics.ignored entry for ${rule.code}${this.describeScope(rule)} matches no diagnostic.`,
      location: { spec: null, config: rule.ruleLocation },
      target: null,
      fix: 'Remove the entry if it is no longer needed.',
    };
  }

  private describeScope(rule: ISuppressionRule): string {
    if (rule.kind === SuppressionKind.location) {
      return ` at ${rule.value}${rule.target === null ? '' : ` for target ${rule.target}`}`;
    }
    return rule.kind === SuppressionKind.target ? ` for target ${rule.value}` : '';
  }
}
