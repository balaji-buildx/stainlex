import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IConfigLocation,
  type IDiagnosticDefinition,
  type ISuppressionRule,
  SuppressionKind,
} from '@stainlex/diagnostics';

import type { DiagnosticIgnoreEntryConfig } from '../interfaces/i-diagnostic-ignore-entry-config.js';
import type { IKeyPositionIndex } from '../interfaces/i-key-position-index.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';
import type { ConfigDiagnosticService } from './config-diagnostic.service.js';
import type { KeyPathService } from './key-path.service.js';

/** `<verb> <path>`, the endpoint form of a location: an HTTP verb, a space and the spec path. */
const endpointLocationPattern = /^(get|put|post|delete|options|head|patch|trace)\s+(\/\S*)$/i;

/** The spec JSON pointer's escapes (RFC 6901): `~` first, so the `~` of `~1` is not escaped again. */
const pointerEscapes: ReadonlyArray<readonly [string, string]> = [
  ['~', '~0'],
  ['/', '~1'],
];

/**
 * Reads `diagnostics.ignored` into suppression rules (F4), raising the findings about the entries
 * themselves.
 *
 * @remarks
 * Matching the rules against diagnostics is `DiagnosticSuppressionService`'s job, in the
 * diagnostics package, which does not know the config's vocabulary. This service is the one place
 * that does: it reads the entry forms and the three location forms.
 */
export class DiagnosticIgnoreRuleService {
  private readonly fatalOnlyCodes: ReadonlySet<string>;

  /**
   * @param keyPathService - writes the key path of an entry, to find where it sits.
   * @param configDiagnosticService - records the findings about entries.
   * @param catalogue - every code, to tell which can only ever be Fatal.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
    private readonly configDiagnosticService: ConfigDiagnosticService,
    catalogue: readonly IDiagnosticDefinition[],
  ) {
    this.fatalOnlyCodes = new Set(
      catalogue
        .filter((definition) =>
          definition.allowedSeverities.every((severity) => severity === DiagnosticSeverity.fatal),
        )
        .map((definition) => definition.code),
    );
  }

  /**
   * Turns every `diagnostics.ignored` entry into a rule.
   *
   * @param config - the validated config.
   * @param positions - where the config's keys sit.
   * @param collector - receives `Config/IgnoreWithoutReason` and `Config/FatalNotSuppressible`.
   * @returns the rules, in source order. An entry for a Fatal-only code gives none.
   * @remarks
   * - A location is a spec JSON pointer (with or without a leading `#`), a config key path, or
   *   `<verb> <path>`, which becomes the pointer of that operation. A plain-string entry is read as
   *   a location (D38, UNCONFIRMED: Stainless's own form is not documented).
   * - A location may also be `<target>:<symbol>`, which acknowledges a surface change (F41,
   *   stainlex-own, UNCONFIRMED). It is kept as written: the symbol is the reader's owner path, the
   *   path the surface diff reports, and a form that matches no change gives `Config/UnusedIgnore`.
   * - An object entry's trimmed `reason` is kept on its rule, `null` when blank or absent.
   * - An object entry naming both `location` and `target` matches only a diagnostic matching both.
   *   An object naming neither applies everywhere.
   * - A plain-string entry is Stainless's documented shorthand and cannot carry a reason, so only an
   *   object entry without `reason` raises `Config/IgnoreWithoutReason` (D38: whether Stainless
   *   requires a reason is UNCONFIRMED). The entry still applies.
   */
  toSuppressionRules(
    config: IStainlessConfig,
    positions: IKeyPositionIndex,
    collector: DiagnosticCollector,
  ): ISuppressionRule[] {
    return Object.entries(config.diagnostics?.ignored ?? {}).flatMap(([code, entries]) => {
      const codeLocation = positions.positionOf(
        this.keyPathService.format(['diagnostics', 'ignored', code]),
      );
      if (this.fatalOnlyCodes.has(code)) {
        this.configDiagnosticService.reportFatalNotSuppressible(collector, codeLocation, code);
        return [];
      }
      if (entries === true) {
        return [this.buildRule(code, SuppressionKind.everywhere, null, codeLocation)];
      }
      return entries.map((entry, index) => {
        const entryLocation =
          positions.positionOf(
            this.keyPathService.format([
              'diagnostics',
              'ignored',
              code,
              this.keyPathService.toToken(String(index), true),
            ]),
          ) ?? codeLocation;
        return this.readEntry(code, entry, entryLocation, collector);
      });
    });
  }

  private readEntry(
    code: string,
    entry: DiagnosticIgnoreEntryConfig,
    entryLocation: IConfigLocation | null,
    collector: DiagnosticCollector,
  ): ISuppressionRule {
    const objectEntry = typeof entry === 'string' ? { location: entry } : entry;
    const reason = typeof entry === 'string' ? null : this.toReason(entry.reason);
    if (typeof entry !== 'string' && reason === null) {
      this.configDiagnosticService.reportIgnoreWithoutReason(collector, entryLocation, code);
    }
    if (objectEntry.location !== undefined) {
      return {
        ...this.buildRule(
          code,
          SuppressionKind.location,
          this.toLocationValue(objectEntry.location),
          entryLocation,
        ),
        target: objectEntry.target ?? null,
        reason,
      };
    }
    return {
      ...(objectEntry.target === undefined
        ? this.buildRule(code, SuppressionKind.everywhere, null, entryLocation)
        : this.buildRule(code, SuppressionKind.target, objectEntry.target, entryLocation)),
      reason,
    };
  }

  /** Trims a reason, and reads a blank or absent one as `null`. */
  private toReason(reason: string | undefined): string | null {
    const trimmed = reason?.trim() ?? '';
    return trimmed === '' ? null : trimmed;
  }

  /** Reads `<verb> <path>` as the operation's pointer, and drops a pointer's leading `#`. */
  private toLocationValue(location: string): string {
    const text = location.trim();
    const endpoint = endpointLocationPattern.exec(text);
    if (endpoint === null) {
      return text.startsWith('#') ? text.slice(1) : text;
    }
    const escapedPath = pointerEscapes.reduce(
      (escaped, [character, escape]) => escaped.replaceAll(character, escape),
      endpoint[2] ?? '',
    );
    return `/paths/${escapedPath}/${(endpoint[1] ?? '').toLowerCase()}`;
  }

  private buildRule(
    code: string,
    kind: SuppressionKind,
    value: string | null,
    ruleLocation: IConfigLocation | null,
  ): ISuppressionRule {
    return { code, kind, value, target: null, reason: null, ruleLocation };
  }
}
