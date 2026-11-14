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
import type { ITargetVariantNames } from '../interfaces/i-target-variant-names.js';
import type { IVariantClaim } from '../interfaces/i-variant-claim.js';
import type { IVariantPair } from '../interfaces/i-variant-pair.js';

/**
 * The load-time checks on a scenario's `divergences` and `targetExceptions`: every entry names a
 * build variant and a run variant its target's driver builds and runs, and every entry can be
 * selected (P1; M5 tasks 401, 402 and 425).
 *
 * @remarks
 * Split out of `ScenarioConsistencyService` and `ScenarioLoaderService` in M5 task 402, which both sat
 * at their size budget, so the rules that read the drivers' variants live in one place. Each
 * refusal is a {@link ScenarioInvalidException} at the node it is about. A target with no driver
 * among `variantsByTarget` is checked as if it had one build variant and one run variant that name
 * none.
 */
export class TargetEntryConsistencyService {
  /**
   * Refuses, in this order:
   * - a `targetExceptions` entry whose `buildVariant` its target's driver never builds, or whose
   *   `runVariant` it never runs;
   * - a `notWritten` entry naming a `runVariant`, since a refused build fails every run variant;
   * - a divergence sharing an edition with an earlier one for its target;
   * - a target exception that, under every build and run variant it holds for, an earlier exception
   *   for its target already answers (so `[v1, v2, variant-less]` is refused for a driver that builds
   *   `v1` and `v2`, while `[v1, variant-less]` loads, the variant-less entry holding for `v2`);
   * - a divergence for a target whose every build and run variant a `notApplicable` exception never
   *   runs.
   *
   * A `notWritten` exception, or a `notApplicable` one for some build or run variants only, beside a
   * divergence stays allowed: the divergence applies once the fixture builds.
   *
   * @param source - the parsed scenario file, to locate a refusal.
   * @param scenario - the scenario, already valid against the schema.
   * @param variantsByTarget - the build and run variant names each target's conformance driver
   *   builds and runs.
   * @throws ScenarioInvalidException at the first entry that breaks a rule.
   */
  assertTargetEntriesSelectable(
    source: IScenarioSource,
    scenario: IScenario,
    variantsByTarget: ReadonlyMap<string, ITargetVariantNames>,
  ): void {
    this.assertVariantsNamed(source, scenario, variantsByTarget);
    this.assertEditionsDistinct(source, scenario.divergences);
    this.assertExceptionsReachable(source, scenario, variantsByTarget);
    this.assertDivergencesRunnable(source, scenario, variantsByTarget);
  }

  /**
   * Refuses a `buildVariant` its target's conformance driver never builds and a `runVariant` it never
   * runs, so neither could ever apply, and a `notWritten` exception that names a `runVariant`.
   */
  private assertVariantsNamed(
    source: IScenarioSource,
    scenario: IScenario,
    variantsByTarget: ReadonlyMap<string, ITargetVariantNames>,
  ): void {
    scenario.targetExceptions.forEach((exception, index) => {
      const names = variantsByTarget.get(exception.target);
      const { target, buildVariant, runVariant } = exception;
      this.assertVariantBuilt(source, {
        kind: 'build',
        index,
        target,
        variant: buildVariant,
        driverVariants: names?.buildVariants,
      });
      this.assertVariantBuilt(source, {
        kind: 'run',
        index,
        target,
        variant: runVariant,
        driverVariants: names?.runVariants,
      });
      if (runVariant !== undefined && exception.kind === TargetExceptionKind.notWritten) {
        const segments = ['targetExceptions', String(index), 'runVariant'];
        this.refuse(
          source,
          segments,
          `${toNodePointer(segments)} is not allowed on a notWritten exception, which holds for every run variant: a refused build fails them all`,
        );
      }
    });
  }

  /** Refuses a variant its target's driver never builds or runs. */
  private assertVariantBuilt(source: IScenarioSource, claim: IVariantClaim): void {
    const { kind, index, target, variant, driverVariants } = claim;
    if (variant === undefined || driverVariants?.includes(variant) !== false) {
      return;
    }
    const segments = ['targetExceptions', String(index), `${kind}Variant`];
    this.refuse(
      source,
      segments,
      `${toNodePointer(segments)} '${variant}' is not a ${kind} variant of the ${target} conformance driver (${driverVariants.join(', ')})`,
    );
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
   * Refuses a target exception that, under every build and run variant it holds for, an earlier
   * exception for its target already answers, naming those earlier exceptions.
   */
  private assertExceptionsReachable(
    source: IScenarioSource,
    scenario: IScenario,
    variantsByTarget: ReadonlyMap<string, ITargetVariantNames>,
  ): void {
    const { targetExceptions } = scenario;
    targetExceptions.forEach((exception, index) => {
      const earlierScenario = { ...scenario, targetExceptions: targetExceptions.slice(0, index) };
      const answers = this.listHeldVariants(exception, variantsByTarget).map(
        ({ buildVariant, runVariant }) =>
          findTargetException(earlierScenario, exception.target, buildVariant, runVariant),
      );
      const answerPointers = answers.flatMap((answer) =>
        answer === undefined ? [] : [`/targetExceptions/${targetExceptions.indexOf(answer)}`],
      );
      if (answerPointers.length < answers.length) {
        return;
      }
      const segments = ['targetExceptions', String(index)];
      const reason = `${toNodePointer(segments)} holds for '${exception.target}' only under build and run variants an earlier exception already holds for (${[...new Set(answerPointers)].join(', ')}), so it can never apply`;
      this.refuse(source, segments, reason);
    });
  }

  /**
   * Refuses a divergence for a target that a `notApplicable` exception never runs, under every build
   * and run variant its driver has.
   */
  private assertDivergencesRunnable(
    source: IScenarioSource,
    scenario: IScenario,
    variantsByTarget: ReadonlyMap<string, ITargetVariantNames>,
  ): void {
    scenario.divergences.forEach((divergence, index) => {
      const { target } = divergence;
      const names = variantsByTarget.get(target);
      const exceptions = this.listVariantPairs(
        names?.buildVariants ?? [undefined],
        names?.runVariants ?? [undefined],
      ).map(({ buildVariant, runVariant }) =>
        findTargetException(scenario, target, buildVariant, runVariant),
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
   * The build and run variant pairs an exception holds for: its own build variant, else every one its
   * target's driver builds, crossed likewise with its run variant; a target with no driver has the one
   * pair that names none.
   */
  private listHeldVariants(
    exception: ITargetException,
    variantsByTarget: ReadonlyMap<string, ITargetVariantNames>,
  ): IVariantPair[] {
    const names = variantsByTarget.get(exception.target);
    return this.listVariantPairs(
      exception.buildVariant === undefined
        ? (names?.buildVariants ?? [undefined])
        : [exception.buildVariant],
      exception.runVariant === undefined
        ? (names?.runVariants ?? [undefined])
        : [exception.runVariant],
    );
  }

  /** Every build variant crossed with every run variant. */
  private listVariantPairs(
    buildVariants: ReadonlyArray<string | undefined>,
    runVariants: ReadonlyArray<string | undefined>,
  ): IVariantPair[] {
    return buildVariants.flatMap((buildVariant) =>
      runVariants.map((runVariant) => ({ buildVariant, runVariant })),
    );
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
