import type { IUnionTypeReference } from '@stainlex/sdk-model';
import { UnwritableShapeKind } from '@stainlex/writer-kit';

import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { IVariantOption } from '../interfaces/i-variant-option.js';
import type { IVariantProbe } from '../interfaces/i-variant-probe.js';

/**
 * Chooses which variant of a union a test value takes (F35): of a union a value is typed as, and of
 * a union of objects an object composes (T7, T10).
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
   * Chooses a union's value: the first option that derives with no `testValue` refusal and has a
   * value, else the first that has a value, its refusals recorded.
   *
   * @remarks
   * Any `testValue` refusal skips an option (a pattern no value can match, lengths that cross, a
   * model in progress), so a recursive group gives way to the leaf its recursion ends in (T10). A
   * clean option's other shapes (`unsatisfiableComposition`) are recorded as it is passed, as before.
   *
   * @param options - the options, in spec order.
   * @param name - the property or parameter the value is for, which names a probe's findings when
   *   none are collected.
   * @param scope - whether optional fields are filled, the models in progress and the findings.
   * @returns the value, or `null` when no option has one.
   */
  chooseValue(
    options: readonly IVariantOption[],
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    const probes: IVariantProbe[] = [];
    for (const option of options) {
      const probe = this.probe(option, name, scope);
      probes.push(probe);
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

  /** Derives one option against a scratch findings collector that records nothing real. */
  private probe(option: IVariantOption, name: string, scope: ITestValueScope): IVariantProbe {
    const findings: ITestValueFindings = {
      shapes: [],
      subject: scope.findings?.subject ?? name,
      specPointer: scope.findings?.specPointer ?? null,
    };
    const value = option.derive({ ...scope, findings });
    const isRefused = findings.shapes.some(({ kind }) => kind === UnwritableShapeKind.testValue);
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
