import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a `call` names an operation the SDK model does not have, such as `card.retrieve` for `cards.retrieve`
 * (appendix A.2).
 *
 * @remarks
 * Exit `1`, a finding about the user's check file.
 */
export class OperationUnknownException extends DomainException {
  readonly code = 'Monitor/OperationUnknown';

  readonly exitCode = 1;

  /**
   * @param call - the operation as written.
   * @param nearestNames - the model's operations closest to it, nearest first; empty when the model has none.
   */
  constructor(
    readonly call: string,
    readonly nearestNames: readonly string[],
  ) {
    super(
      nearestNames.length === 0
        ? `The SDK model has no operation ${call}.`
        : `The SDK model has no operation ${call}. Did you mean ${nearestNames.join(', ')}?`,
    );
  }
}
