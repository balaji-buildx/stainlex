import type { ITargetWriter } from '../ports/target-writer.port.js';

/**
 * Maps a target name to the writer registered for it.
 *
 * @remarks
 * Adding a target means registering one writer; nothing else changes. A target with no writer
 * resolves to `null`, which the pipeline reports as `Config/NotYetHonoured` (F20) rather than
 * failing here, because "no writer yet" is a statement about the config, not a fault of this class.
 */
export class TargetWriterRegistryService {
  /**
   * @param writers - every registered target writer. Their `target` names must be unique.
   */
  constructor(private readonly writers: readonly ITargetWriter[]) {}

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
