import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex conformance --build-variant` names a build variant the target's driver does
 * not have (M5 task 463) (unconfirmed name).
 *
 * @remarks
 * Exit `2`, invalid usage: the variant named cannot be built, and nothing was built.
 */
export class ConformanceBuildVariantUnknownException extends DomainException {
  readonly code = 'conformanceBuildVariantUnknown';

  readonly exitCode = 2;

  /**
   * @param target - the target named.
   * @param buildVariant - the build variant named.
   * @param knownBuildVariants - the driver's build variants, in its order.
   */
  constructor(
    readonly target: string,
    readonly buildVariant: string,
    knownBuildVariants: readonly string[],
  ) {
    super(
      `The ${target} conformance driver has no build variant '${buildVariant}'. Its build variants: ${knownBuildVariants.join(', ')}.`,
    );
  }
}
