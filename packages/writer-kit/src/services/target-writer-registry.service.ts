import { DuplicateTargetWriterException } from '../exceptions/duplicate-target-writer.exception.js';
import type { ITargetWriter } from '../ports/target-writer.port.js';

/**
 * Maps a target name to the writer registered for it.
 *
 * @remarks
 * Adding a target means registering one writer; nothing else changes. A target with no writer
 * resolves to `null`, which the pipeline reports as `Config/NotYetHonoured` (F20) rather than
 * failing here, because "no writer yet" is a statement about the config, not a fault of this class.
 * Registering one target twice is the opposite: a wiring bug in stainlex, so it throws at once
 * instead of silently picking one (P1, nothing is silently ignored).
 */
export class TargetWriterRegistryService {
  /**
   * @param writers - every registered target writer.
   * @throws {DuplicateTargetWriterException} when two writers answer to the same target.
   */
  constructor(private readonly writers: readonly ITargetWriter[]) {
    const seenTargets = new Set<string>();
    for (const writer of writers) {
      if (seenTargets.has(writer.target)) {
        throw new DuplicateTargetWriterException(writer.target);
      }
      seenTargets.add(writer.target);
    }
  }

  /**
   * Looks up the writer for a target.
   *
   * @param target - the target name from the config, e.g. `typescript`.
   * @returns the writer registered for it, or `null` when there is none.
   */
  find(target: string): ITargetWriter | null {
    return this.writers.find((writer) => writer.target === target) ?? null;
  }
}
