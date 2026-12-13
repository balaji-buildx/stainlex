import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a Deno release zip cannot be read: not a zip, not exactly one `deno` or `deno.exe` entry, encrypted or
 * Zip64, an unknown method, over 512 MB, or content that differs from its declared size and CRC-32 (R2).
 *
 * @remarks
 * Exit `1`. Setup checks the zip's SHA-256 against the pin first, so it reaches this only for a pin that names a zip
 * of another shape; it reports it as `Monitor/DenoSetupFailed` and writes nothing.
 */
export class DenoArchiveInvalidException extends DomainException {
  readonly code = 'Monitor/DenoSetupFailed';

  readonly exitCode = 1;

  /**
   * @param reason - what is wrong with the zip, one sentence.
   */
  constructor(reason: string) {
    super(`The Deno archive cannot be read: ${reason}`);
  }
}
