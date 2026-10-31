import type { JsonValue } from '@stainlex/config';
import type { IConfigLocation } from '@stainlex/diagnostics';

import type { ITransformOutcome } from '../interfaces/i-transform-outcome.js';
import type { OriginMappedPositionIndexService } from './origin-mapped-position-index.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Makes the structural edits transform commands are built from (write, copy, rename and remove),
 * keeping the document and both origin lists in step (F5).
 *
 * @remarks
 * Every edit returns a new outcome. A node an edit writes records the entry that wrote it; a node
 * an edit moves keeps pointing at the line it was read from, including every array item that
 * shifts down when an earlier one is removed. Without that, a finding on a later parameter would
 * point one parameter off in the file.
 */
export class TransformEditService {
  /**
   * @param specPointerService - reads and writes the document by pointer.
   * @param originMappedPositionIndexService - re-addresses origins when a subtree moves.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly originMappedPositionIndexService: OriginMappedPositionIndexService,
  ) {}

  /**
   * Writes a value at a pointer whose parent exists.
   *
   * @param outcome - the spec before the edit.
   * @param pointer - where to write.
   * @param value - the value, already cloned by the caller.
   * @param location - the entry the subtree now belongs to, or `null` when there is no config file.
   * @returns the spec after the edit. Origins inside the old subtree no longer apply and are
   *   dropped; the pointer itself keeps the source line of the node it replaced, if any.
   */
  write(
    outcome: ITransformOutcome,
    pointer: string,
    value: JsonValue,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const inner = outcome.origins
      .map(({ pointerPrefix }) => pointerPrefix)
      .filter((pointerPrefix) => pointerPrefix.startsWith(`${pointer}/`));
    return this.recordWriter(
      {
        data: this.specPointerService.writeAt(outcome.data, pointer, value),
        origins: this.originMappedPositionIndexService.dropOrigins(outcome.origins, inner),
        configOrigins: outcome.configOrigins,
      },
      pointer,
      location,
    );
  }

  /**
   * Writes a clone of one node at another pointer whose parent exists.
   *
   * @param outcome - the spec before the edit.
   * @param source - the node copied.
   * @param destination - where the clone goes.
   * @param location - the entry the clone belongs to, or `null`.
   * @returns the spec after the edit; the clone's nodes keep the source lines of the originals,
   *   and nothing of the node it replaced, which may have come from another file, still applies.
   */
  copy(
    outcome: ITransformOutcome,
    source: string,
    destination: string,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const value = structuredClone(this.specPointerService.readAt(outcome.data, source) ?? null);
    const written = this.write(outcome, destination, value, location);
    const origins = this.originMappedPositionIndexService;
    return {
      ...written,
      origins: [
        ...origins.dropOrigins(written.origins, [destination]),
        ...origins.rebaseOrigins(outcome.origins, source, destination),
      ],
    };
  }

  /**
   * Renames a key within its parent object, keeping its place among its siblings. A sibling that
   * already has the new name is replaced.
   *
   * @param outcome - the spec before the edit.
   * @param source - the key's pointer.
   * @param destination - the pointer of the new key, under the same parent object.
   * @param location - the entry the renamed node belongs to, or `null`.
   * @returns the spec after the edit.
   */
  rename(
    outcome: ITransformOutcome,
    source: string,
    destination: string,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const parent = this.specPointerService.parentOf(source);
    const from = this.specPointerService.parse(source)?.at(-1);
    const to = this.specPointerService.parse(destination)?.at(-1) ?? '';
    const siblings = this.specPointerService.readAt(outcome.data, parent);
    const entries: ReadonlyArray<[string, JsonValue]> =
      typeof siblings === 'object' && siblings !== null && !Array.isArray(siblings)
        ? Object.entries(siblings)
        : [];
    const renamed = Object.fromEntries(
      entries
        .filter(([key]) => key !== to)
        .map(([key, item]): [string, JsonValue] => [key === from ? to : key, item]),
    );
    const origins = this.originMappedPositionIndexService;
    const vacated = [source, destination];
    return this.recordWriter(
      {
        data: this.specPointerService.writeAt(outcome.data, parent, renamed),
        origins: [
          ...origins.dropOrigins(outcome.origins, vacated),
          ...origins.rebaseOrigins(outcome.origins, source, destination),
        ],
        configOrigins: [
          ...origins.dropOrigins(outcome.configOrigins, vacated),
          ...origins.reprefixOrigins(outcome.configOrigins, source, destination),
        ],
      },
      destination,
      location,
    );
  }

  /**
   * Removes the node at a pointer, if there is one.
   *
   * @param outcome - the spec before the edit.
   * @param pointer - the node removed.
   * @returns the spec after the edit. Removing an array item shifts every later item down one, and
   *   their origins move with them.
   */
  remove(outcome: ITransformOutcome, pointer: string): ITransformOutcome {
    if (this.specPointerService.readAt(outcome.data, pointer) === undefined) {
      return outcome;
    }
    const parentPointer = this.specPointerService.parentOf(pointer);
    const parent = this.specPointerService.readAt(outcome.data, parentPointer);
    const index = Number(pointer.slice(parentPointer.length + 1));
    const shifted = Array.isArray(parent)
      ? parent.slice(index + 1).map((_, offset) => index + 1 + offset)
      : [];
    const itemAt = (position: number): string => `${parentPointer}/${String(position)}`;
    const vacated = [pointer, ...shifted.map(itemAt)];
    const origins = this.originMappedPositionIndexService;
    return {
      data: this.specPointerService.writeAt(outcome.data, pointer, undefined),
      origins: [
        ...origins.dropOrigins(outcome.origins, vacated),
        ...shifted.flatMap((position) =>
          origins.rebaseOrigins(outcome.origins, itemAt(position), itemAt(position - 1)),
        ),
      ],
      configOrigins: [
        ...origins.dropOrigins(outcome.configOrigins, vacated),
        ...shifted.flatMap((position) =>
          origins.reprefixOrigins(outcome.configOrigins, itemAt(position), itemAt(position - 1)),
        ),
      ],
    };
  }

  /** Records the entry as the writer of a subtree, replacing any earlier writer inside it. */
  private recordWriter(
    outcome: ITransformOutcome,
    pointer: string,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    if (location === null) {
      return outcome;
    }
    const kept = this.originMappedPositionIndexService.dropOrigins(outcome.configOrigins, [
      pointer,
    ]);
    return { ...outcome, configOrigins: [...kept, { pointerPrefix: pointer, location }] };
  }
}
