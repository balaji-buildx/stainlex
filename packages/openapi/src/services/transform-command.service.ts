import type { IJsonObject, ITransformArgsConfig, JsonValue } from '@stainlex/config';
import type { IConfigLocation } from '@stainlex/diagnostics';

import { TransformCommand } from '../enums/transform-command.enum.js';
import { TransformFailureKind } from '../enums/transform-failure-kind.enum.js';
import { TransformFailedException } from '../exceptions/transform-failed.exception.js';
import type { ITransformOutcome } from '../interfaces/i-transform-outcome.js';
import type { SpecPointerService } from './spec-pointer.service.js';
import type { TransformEditService } from './transform-edit.service.js';
import type { TransformTargetService } from './transform-target.service.js';

/** The text `update` replaces with each target's current string when `template` is on. */
const templatePlaceholder = '{{value}}';

/**
 * Runs one transform command over the spec, with the semantics the Stainless transforms reference
 * gives each of the six (F5).
 *
 * @remarks
 * Nothing is changed in place, and every value written is a deep clone, so no two nodes share
 * identity. A command decides what to edit; `TransformEditService` makes each edit with the
 * origins kept in step. A command that cannot apply throws, and its partial result is discarded
 * by the caller.
 */
export class TransformCommandService {
  /**
   * @param transformTargetService - resolves targets, sources and destinations.
   * @param transformEditService - makes each structural edit, with the origins kept in step.
   * @param specPointerService - reads the document and builds pointers.
   */
  constructor(
    private readonly transformTargetService: TransformTargetService,
    private readonly transformEditService: TransformEditService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Runs one command.
   *
   * @param command - the command.
   * @param args - its arguments, as the config writes them.
   * @param outcome - the spec as the previous entry left it.
   * @param location - the entry's config location, recorded on every node it writes, or `null`
   *   when the transforms did not come from a file.
   * @returns the spec after the command.
   * @throws TransformFailedException when the command cannot apply.
   */
  run(
    command: TransformCommand,
    args: ITransformArgsConfig,
    outcome: ITransformOutcome,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    switch (command) {
      case TransformCommand.update:
        return this.requireTargets(outcome, args).reduce(
          (current, pointer) =>
            this.transformEditService.write(
              current,
              pointer,
              this.toUpdatedValue(current, pointer, args),
              location,
            ),
          outcome,
        );
      case TransformCommand.append:
        return this.requireTargets(outcome, args).reduce(
          (current, pointer) => this.append(current, pointer, this.requireValue(args), location),
          outcome,
        );
      case TransformCommand.merge:
        return this.merge(outcome, args, location);
      case TransformCommand.remove:
        return this.remove(outcome, args);
      case TransformCommand.copy:
        return this.copy(outcome, args, location);
      case TransformCommand.move:
        return this.move(outcome, args, location);
    }
  }

  /** Resolves a target whose every item must match, as `update`, `append` and `merge` need. */
  private requireTargets(outcome: ITransformOutcome, args: ITransformArgsConfig): string[] {
    const items = typeof args.target === 'string' ? [args.target] : (args.target ?? []);
    if (items.length === 0) {
      throw new TransformFailedException(TransformFailureKind.noMatch, 'the entry has no target');
    }
    const pointers = items.flatMap((item) => {
      const matched = this.transformTargetService.resolvePointers(outcome.data, [item]);
      if (matched.length === 0) {
        throw new TransformFailedException(
          TransformFailureKind.noMatch,
          `the target ${JSON.stringify(item)} did not match any node`,
        );
      }
      return matched;
    });
    pointers.forEach((pointer) => this.assertNotRoot(pointer));
    return [...new Set(pointers)];
  }

  private requireValue(args: ITransformArgsConfig): JsonValue {
    if (args.value === undefined) {
      throw new TransformFailedException(TransformFailureKind.notObject, 'the entry has no value');
    }
    return args.value;
  }

  private toUpdatedValue(
    outcome: ITransformOutcome,
    pointer: string,
    args: ITransformArgsConfig,
  ): JsonValue {
    const value = this.requireValue(args);
    if (args.template !== true) {
      return structuredClone(value);
    }
    const current = this.specPointerService.readAt(outcome.data, pointer);
    if (typeof current !== 'string' || typeof value !== 'string') {
      throw new TransformFailedException(
        TransformFailureKind.notObject,
        `template needs a string value and a string at ${pointer}`,
      );
    }
    return value.replaceAll(templatePlaceholder, current);
  }

  private append(
    outcome: ITransformOutcome,
    pointer: string,
    value: JsonValue,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const node = this.specPointerService.readAt(outcome.data, pointer);
    if (Array.isArray(node)) {
      const items: readonly JsonValue[] = Array.isArray(value) ? value : [value];
      return items.reduce<ITransformOutcome>(
        (current, item, offset) =>
          this.transformEditService.write(
            current,
            `${pointer}/${String(node.length + offset)}`,
            structuredClone(item),
            location,
          ),
        outcome,
      );
    }
    const properties = this.requireObject(node, pointer);
    const additions = this.requireObject(value, 'the value');
    const existing = Object.keys(additions).filter((key) => Object.hasOwn(properties, key));
    if (existing.length > 0) {
      throw new TransformFailedException(
        TransformFailureKind.propertyExists,
        `${pointer} already has ${existing.join(', ')}`,
      );
    }
    return Object.entries(additions).reduce(
      (current, [key, item]) =>
        this.transformEditService.write(
          current,
          this.specPointerService.childOf(pointer, key),
          structuredClone(item),
          location,
        ),
      outcome,
    );
  }

  private merge(
    outcome: ITransformOutcome,
    args: ITransformArgsConfig,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const value = this.requireObject(this.requireValue(args), 'the value');
    return this.requireTargets(outcome, args).reduce(
      (current, pointer) => this.mergeInto(current, pointer, value, location),
      outcome,
    );
  }

  /** Deep-merges into the object at a pointer, writing only the keys the value sets. */
  private mergeInto(
    outcome: ITransformOutcome,
    pointer: string,
    value: IJsonObject,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    this.requireObject(this.specPointerService.readAt(outcome.data, pointer), pointer);
    return Object.entries(value).reduce((current, [key, item]) => {
      const childPointer = this.specPointerService.childOf(pointer, key);
      const existing = this.specPointerService.readAt(current.data, childPointer);
      return this.isObject(existing) && this.isObject(item)
        ? this.mergeInto(current, childPointer, item, location)
        : this.transformEditService.write(current, childPointer, structuredClone(item), location);
    }, outcome);
  }

  private remove(outcome: ITransformOutcome, args: ITransformArgsConfig): ITransformOutcome {
    if (args.target === undefined) {
      throw new TransformFailedException(TransformFailureKind.noMatch, 'the entry has no target');
    }
    const pointers = this.transformTargetService.resolvePointers(outcome.data, args.target);
    pointers.forEach((pointer) => this.assertNotRoot(pointer));
    const { keys } = args;
    const removed = pointers.flatMap((pointer) => {
      if (keys === undefined) {
        return [pointer];
      }
      const node = this.requireObject(
        this.specPointerService.readAt(outcome.data, pointer),
        pointer,
      );
      return keys
        .filter((key) => Object.hasOwn(node, key))
        .map((key) => this.specPointerService.childOf(pointer, key));
    });
    return removed
      .map((pointer) => this.specPointerService.parse(pointer) ?? [])
      .sort((left, right) => this.compareDescending(left, right))
      .reduce(
        (current, segments) =>
          this.transformEditService.remove(current, this.specPointerService.format(segments)),
        outcome,
      );
  }

  private copy(
    outcome: ITransformOutcome,
    args: ITransformArgsConfig,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const source = this.transformTargetService.resolveSource(outcome.data, args.from);
    const destinations = this.transformTargetService.resolveDestinations(outcome.data, args.to);
    return destinations.reduce((current, destination) => {
      this.assertCreatable(current, destination);
      return this.transformEditService.copy(current, source, destination, location);
    }, outcome);
  }

  private move(
    outcome: ITransformOutcome,
    args: ITransformArgsConfig,
    location: IConfigLocation | null,
  ): ITransformOutcome {
    const source = this.transformTargetService.resolveSource(outcome.data, args.from);
    const destination = this.requireMoveDestination(outcome, args, source);
    this.assertNotRoot(source);
    if (destination === source) {
      return outcome;
    }
    const parent = this.specPointerService.parentOf(source);
    if (
      parent === this.specPointerService.parentOf(destination) &&
      this.isObject(this.specPointerService.readAt(outcome.data, parent))
    ) {
      return this.transformEditService.rename(outcome, source, destination, location);
    }
    this.assertCreatable(outcome, destination);
    const copied = this.transformEditService.copy(outcome, source, destination, location);
    return this.transformEditService.remove(copied, source);
  }

  /**
   * Resolves the one destination of `move`. A destination inside the source would be removed
   * with it, so the move would lose the node; a destination that contains the source would be
   * overwritten by the copy, and the removal would then delete from the copied content. Both fail
   * instead (UNCONFIRMED, D38).
   */
  private requireMoveDestination(
    outcome: ITransformOutcome,
    args: ITransformArgsConfig,
    source: string,
  ): string {
    const destinations = this.transformTargetService.resolveDestinations(outcome.data, args.to);
    const [destination] = destinations;
    if (destination === undefined || destinations.length > 1) {
      throw new TransformFailedException(
        TransformFailureKind.notSingleMatch,
        `to ${JSON.stringify(args.to ?? null)} matched ${String(destinations.length)} nodes, and must match exactly one`,
      );
    }
    if (destination.startsWith(`${source}/`)) {
      throw new TransformFailedException(
        TransformFailureKind.notSingleMatch,
        `to ${destination} is inside from ${source}, so the move would remove what it moved`,
      );
    }
    if (source.startsWith(`${destination}/`)) {
      throw new TransformFailedException(
        TransformFailureKind.notSingleMatch,
        `to ${destination} contains from ${source}, so the move would overwrite what it moves from`,
      );
    }
    return destination;
  }

  private assertNotRoot(pointer: string): void {
    if (pointer === '') {
      throw new TransformFailedException(
        TransformFailureKind.rootNotUpdatable,
        'the target is the document root',
      );
    }
  }

  /** A destination is created only as an object key; an array index must already exist. */
  private assertCreatable(outcome: ITransformOutcome, destination: string): void {
    this.assertNotRoot(destination);
    const parentPointer = this.specPointerService.parentOf(destination);
    const parent = this.specPointerService.readAt(outcome.data, parentPointer);
    const exists = this.specPointerService.readAt(outcome.data, destination) !== undefined;
    if (Array.isArray(parent) && !exists) {
      throw new TransformFailedException(
        TransformFailureKind.cannotCreateIndex,
        `${destination} is not an existing index of the array at ${parentPointer}`,
      );
    }
    if (!Array.isArray(parent)) {
      this.requireObject(parent, parentPointer);
    }
  }

  private requireObject(node: JsonValue | undefined, subject: string): IJsonObject {
    if (!this.isObject(node)) {
      throw new TransformFailedException(
        TransformFailureKind.notObject,
        `${subject} must be an object, not ${Array.isArray(node) ? 'an array' : typeof node}`,
      );
    }
    return node;
  }

  private isObject(node: JsonValue | undefined): node is IJsonObject {
    return typeof node === 'object' && node !== null && !Array.isArray(node);
  }

  /** Orders pointers so array items come in descending index order and children before parents. */
  private compareDescending(left: readonly string[], right: readonly string[]): number {
    const position = left.findIndex((segment, index) => segment !== right[index]);
    const [leftSegment, rightSegment] = [left[position], right[position]];
    if (position === -1 || leftSegment === undefined || rightSegment === undefined) {
      return right.length - left.length;
    }
    const isNumeric = /^\d+$/u.test(leftSegment) && /^\d+$/u.test(rightSegment);
    if (isNumeric) {
      return Number(rightSegment) - Number(leftSegment);
    }
    return rightSegment < leftSegment ? -1 : 1;
  }
}
