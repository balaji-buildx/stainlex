import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IConfigLocation,
  type IDiagnostic,
} from '@stainlex/diagnostics';

import { topLevelEditionScope } from '../constants/edition-registry.constant.js';
import type { EditionSwitch } from '../enums/edition-switch.enum.js';
import type { IEditionDefinition } from '../interfaces/i-edition-definition.js';
import type { IKeyPositionIndex } from '../interfaces/i-key-position-index.js';
import type { IResolvedEditions } from '../interfaces/i-resolved-editions.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';
import type { KeyPathService } from './key-path.service.js';

const editionKey = 'edition';
const targetsSection = 'targets';

/**
 * Resolves the top-level and per-target editions of a config, and answers which edition switches are
 * on (F3).
 *
 * @remarks
 * Built from the edition registry, so a new edition is a new row and no code here changes. Every
 * feature asks `isSwitchOn` and never compares edition dates itself.
 */
export class EditionService {
  /**
   * @param editionRegistry - every known edition, oldest first within each scope.
   * @param keyPathService - reads the registry's opt-out key paths.
   */
  constructor(
    private readonly editionRegistry: readonly IEditionDefinition[],
    private readonly keyPathService: KeyPathService,
  ) {}

  /**
   * Resolves the edition of the config and of each target it lists.
   *
   * @param config - the validated config.
   * @param collector - receives a `Config/UnknownEdition` error for each edition the registry does
   *   not know.
   * @param positions - where the config's keys sit, to point each error at its edition key.
   * @returns the top-level edition, and the edition of each target that has a row in the registry
   *   and appears in the config. Each unknown edition resolves to the oldest of its scope, so
   *   resolution carries on and the user sees every finding in one pass.
   * @remarks
   * - A missing edition resolves to the **oldest** of its scope, never the newest: a project that
   *   never wrote an edition must keep the behaviour it has always had (P9).
   * - The two never cascade. A target without an edition gets its own oldest, whatever the top-level
   *   edition says.
   */
  resolve(
    config: IStainlessConfig,
    collector: DiagnosticCollector,
    positions: IKeyPositionIndex,
  ): IResolvedEditions {
    const topLevel = this.resolveScope(topLevelEditionScope, config, collector, positions);
    const byTarget = this.listTargetScopes()
      .filter((scope) => this.readValue(config, [targetsSection, scope]) !== undefined)
      .map((scope) => ({
        target: scope,
        edition: this.resolveScope(scope, config, collector, positions),
      }));
    return { topLevel, byTarget };
  }

  /**
   * Tells whether an edition switch is on for a config.
   *
   * @param editionSwitch - the behaviour to ask about.
   * @param editions - what `resolve` returned for this config.
   * @param config - the validated config, which holds the opt-out keys.
   * @param target - the target being written, for a switch that belongs to a target; `null` for the
   *   config as a whole.
   * @returns `true` when the switch's edition, or a newer one, is in force and its opt-out key does
   *   not turn it off.
   * @remarks
   * - An opt-out key always wins over the edition (F3).
   * - A target switch is off when `target` is not the switch's own target, because another target's
   *   edition says nothing about it.
   */
  isSwitchOn(
    editionSwitch: EditionSwitch,
    editions: IResolvedEditions,
    config: IStainlessConfig,
    target: string | null,
  ): boolean {
    const definition = this.editionRegistry.find((row) => row.switchesOn.includes(editionSwitch));
    if (definition === undefined) {
      return false;
    }
    const activeEdition = this.findActiveEdition(definition.scope, editions, target);
    return (
      activeEdition !== null &&
      this.isNotOlder(definition, activeEdition) &&
      !this.isOptedOut(definition, config)
    );
  }

  private resolveScope(
    scope: string,
    config: IStainlessConfig,
    collector: DiagnosticCollector,
    positions: IKeyPositionIndex,
  ): string {
    const knownEditions = this.listEditions(scope);
    const keyTokens = this.toEditionKeyTokens(scope);
    const written = this.readValue(config, keyTokens);
    const oldest = knownEditions[0] ?? '';
    if (typeof written !== 'string') {
      return oldest;
    }
    if (knownEditions.includes(written)) {
      return written;
    }
    collector.add(this.toUnknownEditionDiagnostic(scope, written, positions));
    return oldest;
  }

  private toUnknownEditionDiagnostic(
    scope: string,
    written: string,
    positions: IKeyPositionIndex,
  ): IDiagnostic {
    const keyPath = this.keyPathService.format(this.toEditionKeyTokens(scope));
    const position = positions.positionOf(keyPath);
    const location: IConfigLocation | null = position === null ? null : { ...position, keyPath };
    return {
      code: 'Config/UnknownEdition',
      severity: DiagnosticSeverity.error,
      message: `${keyPath}: ${written} is not a known edition. Valid editions: ${this.listEditions(scope).join(', ')}.`,
      location: { spec: null, config: location },
      target: scope === topLevelEditionScope ? null : scope,
      fix: null,
    };
  }

  private findActiveEdition(
    scope: string,
    editions: IResolvedEditions,
    target: string | null,
  ): string | null {
    if (scope === topLevelEditionScope) {
      return editions.topLevel;
    }
    const resolved = editions.byTarget.find(
      (entry) => entry.target === scope && entry.target === target,
    );
    return resolved?.edition ?? null;
  }

  private isNotOlder(definition: IEditionDefinition, activeEdition: string): boolean {
    const knownEditions = this.listEditions(definition.scope);
    return knownEditions.indexOf(activeEdition) >= knownEditions.indexOf(definition.edition);
  }

  private isOptedOut(definition: IEditionDefinition, config: IStainlessConfig): boolean {
    if (definition.optOutKeyPath === null) {
      return false;
    }
    const value = this.readValue(config, this.keyPathService.parse(definition.optOutKeyPath));
    return definition.optOutValues.some((optOutValue) => optOutValue === value);
  }

  /** Lists the editions of one scope in registry order, oldest first. */
  private listEditions(scope: string): readonly string[] {
    return this.editionRegistry.filter((row) => row.scope === scope).map((row) => row.edition);
  }

  /** Lists the target names the registry has editions for, in registry order. */
  private listTargetScopes(): readonly string[] {
    const scopes = this.editionRegistry
      .map((row) => row.scope)
      .filter((scope) => scope !== topLevelEditionScope);
    return [...new Set(scopes)];
  }

  private toEditionKeyTokens(scope: string): readonly string[] {
    return scope === topLevelEditionScope ? [editionKey] : [targetsSection, scope, editionKey];
  }

  /**
   * Reads the value at a key path of the config.
   *
   * @remarks
   * Walks the data rather than the interface because the registry names keys as data, and a key
   * the config interface does not model (`targets.python.options.use_uv`) is still readable.
   */
  private readValue(config: IStainlessConfig, tokens: readonly string[]): unknown {
    let current: unknown = config;
    for (const token of tokens) {
      if (typeof current !== 'object' || current === null) {
        return undefined;
      }
      current = Reflect.get(current, token);
    }
    return current;
  }
}
