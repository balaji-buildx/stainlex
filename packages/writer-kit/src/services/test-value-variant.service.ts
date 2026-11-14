import type { IUnionTypeReference } from '@stainlex/sdk-model';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import { UnwritableShapeKind } from '../enums/unwritable-shape-kind.enum.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { TestValueOmissionService } from './test-value-omission.service.js';

import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueMatchScope } from '../interfaces/i-test-value-match-scope.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { IVariantChoice } from '../interfaces/i-variant-choice.js';
import type { IVariantOption } from '../interfaces/i-variant-option.js';
import type { IVariantProbe } from '../interfaces/i-variant-probe.js';
import type { TestValueCandidateService } from './test-value-candidate.service.js';
import type { TestValueMatchService } from './test-value-match.service.js';

/**
 * Chooses which variant of a union a test value takes (F35): of a union a value is typed as, and of
 * a union of objects an object composes (T7, T8b, T10).
 *
 * @remarks
 * Each option is derived once, against a scratch findings collector, and the probe is kept: the
 * chosen option's shapes are replayed into the real collector rather than derived again, so nested
 * unions cost one derivation per option and level, not two (m6). The probe's collector takes the
 * real one's subject and pointer, so a replayed shape is the one a second derivation would record.
 * A test being written (no collector) derives the chosen option again only when it recorded a shape,
 * which then throws as it always did. Every rule here is stainlex's own, UNCONFIRMED against
 * Stainless.
 */
export class TestValueVariantService {
  /**
   * @param testValueMatchService - decides whether a value may satisfy a variant.
   * @param testValueCandidateService - lists the values a variant can try.
   * @param testValueOmissionService - finds a value with no valid derivation that blocks an option.
   */
  constructor(
    private readonly testValueMatchService: TestValueMatchService,
    private readonly testValueCandidateService: TestValueCandidateService,
    private readonly testValueOmissionService: TestValueOmissionService,
  ) {}

  /**
   * Chooses a union's value.
   *
   * @remarks
   * - An `anyOf` takes the first option that derives with no `testValue` refusal and has a value,
   *   else the first that has a value, its refusals recorded. Any `testValue` refusal skips an option
   *   (a pattern no value can match, lengths that cross, a model in progress), so a recursive group
   *   gives way to the leaf its recursion ends in (T10). A clean option's other shapes
   *   (`unsatisfiableComposition`) are recorded as it is passed.
   * - A `oneOf` takes, of its clean options in spec order, the first candidate
   *   (`TestValueCandidateService`) that may match its own variant, and the object it is merged into,
   *   and certainly matches no other variant (`TestValueMatchService`), because the mock refuses a
   *   value that matches two (C4). When none does, it takes the `anyOf`'s value, marked ambiguous
   *   when it matches two or more variants (U1), never refused.
   *
   * @param choice - the union, its options and the object it is merged into, if any.
   * @param name - the property or parameter the value is for.
   * @param scope - whether optional fields are filled, the models in progress and the findings.
   * @returns the value, or `null` when no option has one.
   */
  chooseValue(choice: IVariantChoice, name: string, scope: ITestValueScope): TestValue | null {
    const probes: IVariantProbe[] = [];
    if (!choice.union.isExclusive) {
      return this.chooseFirst(choice.options, probes, name, scope);
    }
    return (
      this.chooseExclusive(choice, probes, name, scope) ??
      this.chooseAmbiguous(choice, probes, name, scope)
    );
  }

  /**
   * Builds the discriminator setting of a union's variant.
   *
   * @param union - the union, whose `discriminatorProperty` names the property.
   * @param value - the variant's discriminator value.
   * @returns the setting, or `null` when the union or the variant has none.
   */
  toDiscriminator(union: IUnionTypeReference, value: string | null): IDiscriminatorSetting | null {
    const { discriminatorProperty } = union;
    return discriminatorProperty === null || value === null
      ? null
      : { propertyName: discriminatorProperty, value };
  }

  /**
   * Takes the first clean option that has a value, else the first that has one, probing each option
   * once into `probes`.
   */
  private chooseFirst(
    options: readonly IVariantOption[],
    probes: IVariantProbe[],
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    for (const [index, option] of options.entries()) {
      const probe = (probes[index] ??= this.probe(option, name, scope));
      const value = probe.isRefused ? null : this.settle(option, probe, scope);
      if (value !== null) {
        return value;
      }
    }
    for (const [index, option] of options.entries()) {
      const probe = probes[index];
      const value = probe === undefined ? null : this.settle(option, probe, scope);
      if (value !== null) {
        return value;
      }
    }
    return null;
  }

  /**
   * Takes the first candidate of a clean option that matches its variant alone, recording that
   * option's shapes, or `null` when no candidate does. A candidate is judged as it is sent: with
   * what has no valid derivation pruned out, so an entry pruning removes never makes it exclusive
   * (D4 review M1).
   */
  private chooseExclusive(
    choice: IVariantChoice,
    probes: IVariantProbe[],
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    for (const [index, option] of choice.options.entries()) {
      const probe = (probes[index] ??= this.probe(option, name, scope));
      const candidates =
        probe.isRefused || probe.value === null
          ? []
          : this.testValueCandidateService.listCandidates(
              probe.value,
              option.variantIndex,
              choice.union,
              scope,
            );
      const exclusive = candidates.find((candidate) => {
        const sent = this.testValueOmissionService.pruneValue(candidate).result;
        return sent !== null && this.isExclusiveMatch(sent, option.variantIndex, choice, scope);
      });
      if (exclusive !== undefined) {
        this.settle(option, probe, scope);
        return exclusive;
      }
    }
    return null;
  }

  /**
   * Takes the value an `anyOf` would, marking it ambiguous when it matches two or more of the
   * union's variants, so a later step can leave it out or skip the test (U1).
   */
  private chooseAmbiguous(
    choice: IVariantChoice,
    probes: IVariantProbe[],
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    const value = this.chooseFirst(choice.options, probes, name, scope);
    if (value === null) {
      return null;
    }
    const variantNames = choice.union.variants
      .filter(({ type }) =>
        this.testValueMatchService.matches(value, type, this.toMatchScope(scope)),
      )
      .map((variant) => variant.name);
    return variantNames.length < 2
      ? value
      : {
          kind: TestValueKind.ambiguous,
          value,
          name,
          variantNames,
          subject: scope.findings?.subject ?? null,
          specPointer: scope.findings?.specPointer ?? null,
        };
  }

  /**
   * Whether a candidate may match its own variant and the object it is merged into, and certainly
   * matches no other variant.
   */
  private isExclusiveMatch(
    candidate: TestValue,
    variantIndex: number,
    choice: IVariantChoice,
    scope: ITestValueScope,
  ): boolean {
    const matchScope = this.toMatchScope(scope);
    const { holder } = choice;
    const isHolderHeld =
      holder === null || this.testValueMatchService.matchesSource(candidate, holder, matchScope);
    return (
      isHolderHeld &&
      choice.union.variants.every(
        ({ type }, index) =>
          this.testValueMatchService.matches(candidate, type, matchScope) ===
          (index === variantIndex),
      )
    );
  }

  /** Builds the scope a value is matched in: where it is written, and whether the mock coerces it. */
  private toMatchScope(scope: ITestValueScope): ITestValueMatchScope {
    return {
      typeReader: scope.typeReader,
      enteredModels: [],
      isCoerced: scope.isCoerced,
      isOneOfExclusive: false,
      isExcessPropertyRefused: false,
      isFormatExact: false,
    };
  }

  /**
   * Derives one option against a scratch findings collector that records nothing real. An option
   * that records a `testValue` refusal, or whose value holds one with no valid derivation that no
   * optional entry could leave out (T11, D4), is refused, so a union takes its next variant (T2).
   */
  private probe(option: IVariantOption, name: string, scope: ITestValueScope): IVariantProbe {
    const findings: ITestValueFindings = {
      shapes: [],
      subject: scope.findings?.subject ?? name,
      specPointer: scope.findings?.specPointer ?? null,
    };
    const value = option.derive({ ...scope, findings });
    const isRefused =
      (value !== null && this.testValueOmissionService.holdsBlockingOmission(value)) ||
      findings.shapes.some(({ kind }) => kind === UnwritableShapeKind.testValue);
    return { value, shapes: findings.shapes, isRefused };
  }

  /**
   * Takes a probed option's value, recording its shapes as deriving it for real would: replayed
   * into the collector, or, when a test is being written, by deriving it again, which throws.
   */
  private settle(
    option: IVariantOption,
    probe: IVariantProbe,
    scope: ITestValueScope,
  ): TestValue | null {
    if (probe.shapes.length === 0) {
      return probe.value;
    }
    if (scope.findings === null) {
      return option.derive(scope);
    }
    scope.findings.shapes.push(...probe.shapes);
    return probe.value;
  }
}
