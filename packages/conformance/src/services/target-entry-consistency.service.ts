import {
  resolveNodePosition,
  toNodePointer,
} from '../constants/scenario-node-position.constant.js';
import { findTargetException } from '../constants/target-exception.constant.js';
import { TargetExceptionKind } from '../enums/target-exception-kind.enum.js';
import { ScenarioInvalidException } from '../exceptions/scenario-invalid.exception.js';
import type { IDivergence } from '../interfaces/i-divergence.js';
import type { IScenario } from '../interfaces/i-scenario.js';
import type { IScenarioSource } from '../interfaces/i-scenario-source.js';
import type { ITargetException } from '../interfaces/i-target-exception.js';

/**
 * The load-time checks on a scenario's `divergences` and `targetExceptions`: every entry names a
 * build variant its target's driver builds, and every entry can be selected (P1; M5 tasks 401 and
 * 402).
 *
 * @remarks
 * Split out of `ScenarioConsistencyService` and `ScenarioLoaderService` in M5 task 402, which both sat
 * at their size budget, so the rules that read the drivers' build variants live in one place. Each
 * refusal is a {@link ScenarioInvalidException} at the node it is about. A target with no driver
 * among `buildVariantsByTarget` is checked as if it had one build variant that names none.
 */
export class TargetEntryConsistencyService {
  /**
   * Refuses, in this order:
   * - a `targetExceptions` entry whose `buildVariant` its target's driver never builds;
   * - a divergence sharing an edition with an earlier one for its target;
   * - a target exception that, under every build variant it holds for, an earlier exception for its
   *   target already answers (so `[v1, v2, variant-less]` is refused for a driver that builds `v1`
   *   and `v2`, while `[v1, variant-less]` loads, the variant-less entry holding for `v2`);
   * - a divergence for a target whose every build variant a `notApplicable` exception never runs.
   *
   * A `notWritten` exception, or a `notApplicable` one for some build variants only, beside a
   * divergence stays allowed: the divergence applies once the fixture builds.
   *
   * @param source - the parsed scenario file, to locate a refusal.
   * @param scenario - the scenario, already valid against the schema.
   * @param buildVariantsByTarget - the build variant names each target's conformance driver builds.
   * @throws ScenarioInvalidException at the first entry that breaks a rule.
   */
  assertTargetEntriesSelectable(
    source: IScenarioSource,
    scenario: IScenario,
    buildVariantsByTarget: ReadonlyMap<string, readonly string[]>,
  ): void {
    this.assertBuildVariantsBuilt(source, scenario, buildVariantsByTarget);
    this.assertEditionsDistinct(source, scenario.divergences);
    this.assertExceptionsReachable(source, scenario, buildVariantsByTarget);
    this.assertDivergencesRunnable(source, scenario, buildVariantsByTarget);
  }

  /** Refuses a `buildVariant` its target's conformance driver never builds, so it could never apply. */
  private assertBuildVariantsBuilt(
    source: IScenarioSource,
    scenario: IScenario,
    buildVariantsByTarget: ReadonlyMap<string, readonly string[]>,
  ): void {
    scenario.targetExceptions.forEach(({ target, buildVariant }, index) => {
      const builtVariants = buildVariantsByTarget.get(target);
      if (buildVariant === undefined || builtVariants?.includes(buildVariant) !== false) {
        return;
      }
      const segments = ['targetExceptions', String(index), 'buildVariant'];
      this.refuse(
        source,
        segments,
        `${toNodePointer(segments)} '${buildVariant}' is not a build variant of the ${target} conformance driver (${builtVariants.join(', ')})`,
      );
    });
  }

  /** Refuses a divergence sharing an edition with an earlier one for its target. */
  private assertEditionsDistinct(
    source: IScenarioSource,
    divergences: readonly IDivergence[],
  ): void {
    divergences.forEach((divergence, index) => {
      const earlierIndex = divergences
        .slice(0, index)
        .findIndex((earlier) => this.isSharingEdition(earlier, divergence));
      if (earlierIndex !== -1) {
        const segments = ['divergences', String(index), 'editions'];
        const reason = `${toNodePointer(segments)} shares an edition with /divergences/${earlierIndex}/editions for '${divergence.target}', so it can never be selected`;
        this.refuse(source, segments, reason);
      }
    });
  }

  /**
   * Refuses a target exception that, under every build variant it holds for, an earlier exception
   * for its target already answers, naming those earlier exceptions.
   */
  private assertExceptionsReachable(
    source: IScenarioSource,
    scenario: IScenario,
    buildVariantsByTarget: ReadonlyMap<string, readonly string[]>,
  ): void {
    const { targetExceptions } = scenario;
    targetExceptions.forEach((exception, index) => {
      const earlierScenario = { ...scenario, targetExceptions: targetExceptions.slice(0, index) };
      const answers = this.listHeldVariants(exception, buildVariantsByTarget).map((buildVariant) =>
        findTargetException(earlierScenario, exception.target, buildVariant),
      );
      const answerPointers = answers.flatMap((answer) =>
        answer === undefined ? [] : [`/targetExceptions/${targetExceptions.indexOf(answer)}`],
      );
      if (answerPointers.length < answers.length) {
        return;
      }
      const segments = ['targetExceptions', String(index)];
      const reason = `${toNodePointer(segments)} holds for '${exception.target}' only under build variants an earlier exception already holds for (${[...new Set(answerPointers)].join(', ')}), so it can never apply`;
      this.refuse(source, segments, reason);
    });
  }

  /**
   * Refuses a divergence for a target that a `notApplicable` exception never runs, under every build
   * variant its driver builds.
   */
  private assertDivergencesRunnable(
    source: IScenarioSource,
    scenario: IScenario,
    buildVariantsByTarget: ReadonlyMap<string, readonly string[]>,
  ): void {
    scenario.divergences.forEach((divergence, index) => {
      const { target } = divergence;
      const exceptions = (buildVariantsByTarget.get(target) ?? [undefined]).map((buildVariant) =>
        findTargetException(scenario, target, buildVariant),
      );
      const [firstException] = exceptions;
      const isNeverRun = exceptions.every(
        (exception) => exception?.kind === TargetExceptionKind.notApplicable,
      );
      if (isNeverRun && firstException !== undefined) {
        const segments = ['divergences', String(index)];
        const reason = `${toNodePointer(segments)} is for '${target}', which /targetExceptions/${scenario.targetExceptions.indexOf(firstException)} never runs, so it can never be selected`;
        this.refuse(source, segments, reason);
      }
    });
  }

  /**
   * The build variants an exception holds for: its own, else every one its target's driver builds,
   * else (a target with no driver) the one that names none.
   */
  private listHeldVariants(
    exception: ITargetException,
    buildVariantsByTarget: ReadonlyMap<string, readonly string[]>,
  ): ReadonlyArray<string | undefined> {
    if (exception.buildVariant !== undefined) {
      return [exception.buildVariant];
    }
    return buildVariantsByTarget.get(exception.target) ?? [undefined];
  }

  /** Whether two divergences name one target and share an edition. */
  private isSharingEdition(first: IDivergence, second: IDivergence): boolean {
    return (
      first.target === second.target &&
      first.editions.some((edition) => second.editions.includes(edition))
    );
  }

  /** Throws at the node `segments` names, or its nearest present ancestor. */
  private refuse(source: IScenarioSource, segments: readonly string[], reason: string): never {
    throw new ScenarioInvalidException(resolveNodePosition(source, segments), reason);
  }
}
