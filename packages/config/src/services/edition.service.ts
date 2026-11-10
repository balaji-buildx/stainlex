import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IConfigLocation,
  type IDiagnostic,
} from '@stainlex/diagnostics';

import { targetsSection } from '../constants/config-sections.constant.js';
import { topLevelEditionScope } from '../constants/edition-registry.constant.js';
import type { EditionSwitch } from '../enums/edition-switch.enum.js';
import type { IAmbiguousKeyPlacement } from '../interfaces/i-ambiguous-key-placement.js';
import type { IEditionDefinition } from '../interfaces/i-edition-definition.js';
import type { IEditionSwitchReportScope } from '../interfaces/i-edition-switch-report-scope.js';
import type { IKeyPositionIndex } from '../interfaces/i-key-position-index.js';
import type { IResolvedEditions } from '../interfaces/i-resolved-editions.js';
import type { IWorkspace } from '../interfaces/i-workspace.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';
import type { EditionSwitchDiagnosticService } from './edition-switch-diagnostic.service.js';
import type { KeyPathService } from './key-path.service.js';

const editionKey = 'edition';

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
   * @param editionSwitchDiagnosticService - decides what each switch that is on is reported as.
   * @param keyPathService - reads the registry's opt-out key paths.
   * @param ambiguousKeyPlacements - the opt-out keys also read at a second placement.
   */
  constructor(
    private readonly editionRegistry: readonly IEditionDefinition[],
    private readonly editionSwitchDiagnosticService: EditionSwitchDiagnosticService,
    private readonly keyPathService: KeyPathService,
    private readonly ambiguousKeyPlacements: readonly IAmbiguousKeyPlacement[],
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
   * - An opt-out key with an ambiguous placement is read at its second placement when the documented
   *   one is absent (`ambiguousKeyPlacements`).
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

  /**
   * Reports every edition switch that is on and that no feature honours yet (rulings G11, G43, G49,
   * G51; P1: never silently wrong output), and every honoured one with a caveat (D34).
   *
   * @param scope - the config, its editions and key positions, and the targets being generated.
   * @param collector - receives one `Config/NotYetHonoured` per unhonoured switch that is on,
   *   naming its features: at the severity its definition gives when a generated target's output
   *   would change, and a Note otherwise. It also receives one Warning, under the caveat's code,
   *   per honoured switch with a caveat that is on while a generated target's output changes.
   * @remarks
   * A caveat says what stainlex cannot verify about the honoured behaviour (`Config/
   * NormalizerV2Unverified`: Stainless documents only some of what V2 changes). It is not raised
   * when nothing generated changes, because then there is no output to doubt.
   * Driven by the registry: every row's switches are asked, a target switch for its own target.
   * A target switch changes generated output only when its target is generated, and a top-level
   * switch only when some target is; otherwise nothing built differs, so it is F2's lowest tier,
   * as the unhonoured-key report treats a skipped target's keys (G51).
   * The finding sits on the opt-out key when the config writes it without opting out, and on the
   * edition key otherwise, because that is what switched the behaviour on. A switch is on only
   * under an edition newer than its scope's oldest, so the edition key is always written then.
   */
  reportUnhonouredSwitches(scope: IEditionSwitchReportScope, collector: DiagnosticCollector): void {
    const { config, editions, positions, generatedTargets } = scope;
    for (const definition of this.editionRegistry) {
      const target = definition.scope === topLevelEditionScope ? null : definition.scope;
      const activeEdition = this.findActiveEdition(definition.scope, editions, target) ?? '';
      const location = positions.positionOf(this.resolveSwitchKeyPath(definition, config));
      const isOutputChanged =
        target === null ? generatedTargets.length > 0 : generatedTargets.includes(target);
      definition.switchesOn
        .filter((editionSwitch) => this.isSwitchOn(editionSwitch, editions, config, target))
        .forEach((editionSwitch) => {
          const diagnostic = this.editionSwitchDiagnosticService.buildSwitchDiagnostic(
            editionSwitch,
            { definition, activeEdition, location, isOutputChanged },
          );
          if (diagnostic !== null) {
            collector.add(diagnostic);
          }
        });
    }
  }

  /**
   * Reports each opt-out key written at its ambiguous second placement, which is read with the same
   * meaning (F7; key mapping, config keys).
   *
   * @param config - the validated config.
   * @param positions - where the config's keys sit.
   * @param collector - receives one `Migration/AmbiguousPlacement` Note per key written there, at that
   *   key, saying which value is used.
   */
  reportAmbiguousPlacements(
    config: IStainlessConfig,
    positions: IKeyPositionIndex,
    collector: DiagnosticCollector,
  ): void {
    for (const { keyPath, alternativeKeyPath } of this.ambiguousKeyPlacements) {
      if (this.readValue(config, this.keyPathService.parse(alternativeKeyPath)) === undefined) {
        continue;
      }
      const isOverridden = this.readValue(config, this.keyPathService.parse(keyPath)) !== undefined;
      collector.add({
        code: 'Migration/AmbiguousPlacement',
        severity: DiagnosticSeverity.note,
        message: isOverridden
          ? `${alternativeKeyPath} is the ambiguous placement of ${keyPath}; ${keyPath} is also set and wins.`
          : `${alternativeKeyPath} is read as ${keyPath}, its documented placement.`,
        location: { spec: null, config: positions.positionOf(alternativeKeyPath), surface: null },
        target: null,
        fix: `Move it to ${keyPath}.`,
      });
    }
  }

  /**
   * Checks the workspace's pinned `generator_version` against the running generator (F3).
   *
   * @param workspace - the resolved workspace.
   * @param runningVersion - the version of the running generator.
   * @param collector - receives a `Config/GeneratorVersionMismatch` error on a difference.
   * @returns `true` when the workspace pins another version, so the caller stops the build. A
   *   workspace with no pin matches any version.
   * @remarks
   * The versions are compared as written, with no semver range: a pin names the one generator the
   * workspace was built with. The error sits at the pin in the workspace file, and the remaining
   * stages still report their findings before the run stops.
   */
  reportGeneratorVersionMismatch(
    workspace: IWorkspace,
    runningVersion: string,
    collector: DiagnosticCollector,
  ): boolean {
    const { generatorVersion, generatorVersionLocation } = workspace;
    if (generatorVersion === null || generatorVersion === runningVersion) {
      return false;
    }
    collector.add({
      code: 'Config/GeneratorVersionMismatch',
      severity: DiagnosticSeverity.error,
      message: `The workspace pins generator_version ${generatorVersion}, but this is stainlex ${runningVersion}; the build stops before writing anything.`,
      location: { spec: null, config: generatorVersionLocation, surface: null },
      target: null,
      fix: `Run stainlex ${generatorVersion}, or change generator_version to ${runningVersion}.`,
    });
    return true;
  }

  /**
   * Reports the edition of every scope and the switches each has on, for `--verbose`.
   *
   * @param editions - what `resolve` returned for this config.
   * @param config - the validated config, which holds the opt-out keys.
   * @param positions - where the config's keys sit.
   * @param collector - receives one `Config/EditionsResolved` Note.
   * @remarks
   * Scopes are listed top level first, then each target in registry order, so the text is the same
   * on every run. A switch an opt-out key turned off is not listed: the report says what the build
   * will do, not what the edition alone would do.
   */
  reportResolvedEditions(
    editions: IResolvedEditions,
    config: IStainlessConfig,
    positions: IKeyPositionIndex,
    collector: DiagnosticCollector,
  ): void {
    const scopes = [{ edition: editions.topLevel, target: null }, ...editions.byTarget];
    const listing = scopes
      .map(({ edition, target }) => {
        const active = this.listSwitchesOn(editions, config, target);
        return `${edition} (${active.length === 0 ? 'no switches on' : `switches on: ${active.join(', ')}`})`;
      })
      .join('; ');
    const position = positions.positionOf(editionKey);
    collector.add({
      code: 'Config/EditionsResolved',
      severity: DiagnosticSeverity.note,
      message: `Editions resolved: ${listing}.`,
      location: {
        spec: null,
        config: position === null ? null : { ...position, keyPath: editionKey },
        surface: null,
      },
      target: null,
      fix: null,
    });
  }

  /** Lists the switches that are on for one scope, in registry order. */
  private listSwitchesOn(
    editions: IResolvedEditions,
    config: IStainlessConfig,
    target: string | null,
  ): readonly EditionSwitch[] {
    const scope = target ?? topLevelEditionScope;
    return this.editionRegistry
      .filter((row) => row.scope === scope)
      .flatMap((row) => row.switchesOn)
      .filter((editionSwitch) => this.isSwitchOn(editionSwitch, editions, config, target));
  }

  /**
   * Picks the key a switch's finding sits on: the opt-out key when the config writes it, else the
   * edition key of the switch's scope.
   */
  private resolveSwitchKeyPath(definition: IEditionDefinition, config: IStainlessConfig): string {
    const { optOutKeyPath } = definition;
    if (
      optOutKeyPath !== null &&
      this.readValue(config, this.keyPathService.parse(optOutKeyPath)) !== undefined
    ) {
      return optOutKeyPath;
    }
    return this.keyPathService.format(this.toEditionKeyTokens(definition.scope));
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
    if (!knownEditions.includes(written)) {
      collector.add(this.toUnknownEditionDiagnostic(scope, written, positions));
      return oldest;
    }
    if (this.editionRegistry.some((row) => row.edition === written && !row.isVerified)) {
      collector.add(this.toUnverifiedEditionDiagnostic(scope, written, positions));
    }
    return written;
  }

  private toUnverifiedEditionDiagnostic(
    scope: string,
    written: string,
    positions: IKeyPositionIndex,
  ): IDiagnostic {
    const keyPath = this.keyPathService.format(this.toEditionKeyTokens(scope));
    const position = positions.positionOf(keyPath);
    const location: IConfigLocation | null = position === null ? null : { ...position, keyPath };
    return {
      code: 'Config/UnverifiedEdition',
      severity: DiagnosticSeverity.warning,
      message: `${keyPath}: ${written} is a known edition, but what it changes is unconfirmed, so stainlex cannot honour it.`,
      location: { spec: null, config: location, surface: null },
      target: scope === topLevelEditionScope ? null : scope,
      fix: null,
    };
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
      location: { spec: null, config: location, surface: null },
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
    const { optOutKeyPath } = definition;
    if (optOutKeyPath === null) {
      return false;
    }
    const alternativeKeyPath = this.ambiguousKeyPlacements.find(
      (placement) => placement.keyPath === optOutKeyPath,
    )?.alternativeKeyPath;
    const value =
      this.readValue(config, this.keyPathService.parse(optOutKeyPath)) ??
      (alternativeKeyPath === undefined
        ? undefined
        : this.readValue(config, this.keyPathService.parse(alternativeKeyPath)));
    return definition.optOutValues.some((optOutValue) => optOutValue === value);
  }

  /**
   * Names the newest verified edition of a scope, for a project that starts current (F9).
   *
   * @param scope - `topLevelEditionScope`, or a target name such as `typescript`.
   * @returns the last registry row of the scope whose changes are confirmed, which is the newest
   *   because rows are listed oldest first. A later unverified row is skipped, because writing it
   *   would raise `Config/UnverifiedEdition`. `null` when the scope has no verified edition.
   */
  newestVerifiedEdition(scope: string): string | null {
    return (
      this.editionRegistry.filter((row) => row.scope === scope && row.isVerified).at(-1)?.edition ??
      null
    );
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
