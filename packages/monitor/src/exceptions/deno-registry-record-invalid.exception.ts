import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a `DENO_DIR`'s registry record (`.npm-registry`) holds no http or https URL (R2). Setup and the seed
 * write a stripped http or https URL before the marker, so only a record changed by hand reaches this.
 *
 * @remarks
 * Exit `1`. The script sandbox reports it as the failure of the script it was about to run, naming the record, and
 * does not start Deno: Deno would otherwise fall back to npm's own registry and miss the cached libraries without
 * saying why. Running `stainlex monitor setup` again into a fresh `DENO_DIR` rewrites the record.
 */
export class DenoRegistryRecordInvalidException extends DomainException {
  readonly code = 'Monitor/DenoSetupFailed';

  readonly exitCode = 1;

  /**
   * @param recordPath - the record's absolute path.
   */
  constructor(recordPath: string) {
    super(
      `${recordPath} holds no http or https registry URL; set Deno up again with \`stainlex monitor setup\` into a fresh DENO_DIR`,
    );
  }
}
