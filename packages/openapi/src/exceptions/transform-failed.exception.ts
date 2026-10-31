import { DomainException } from '@stainlex/diagnostics';

import type { TransformFailureKind } from '../enums/transform-failure-kind.enum.js';

/**
 * Raised when a transform entry cannot apply to the spec.
 *
 * @remarks
 * Internal to the transform stage: `SpecTransformService` catches it, records `Transform/Failed`
 * at the entry and stops the stage, so it never reaches the CLI. It is a `DomainException`
 * because the failure is about the user's config, not a stainlex fault; the exit code is the one
 * that finding would cause.
 */
export class TransformFailedException extends DomainException {
  readonly code = 'transformFailed';

  readonly exitCode = 1;

  /**
   * @param kind - which of the documented failure cases this is.
   * @param detail - what failed, in the user's terms, ending without a full stop.
   */
  constructor(
    readonly kind: TransformFailureKind,
    readonly detail: string,
  ) {
    super(`The transform failed (${kind}): ${detail}.`);
  }
}
