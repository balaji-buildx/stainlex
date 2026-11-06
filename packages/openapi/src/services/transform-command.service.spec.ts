import type { IJsonObject, ITransformArgsConfig, JsonValue } from '@stainlex/config';
import type { IConfigLocation } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { TransformCommand } from '../enums/transform-command.enum.js';
import { TransformFailureKind } from '../enums/transform-failure-kind.enum.js';
import { TransformFailedException } from '../exceptions/transform-failed.exception.js';
import type { ITransformOutcome } from '../interfaces/i-transform-outcome.js';
import { OriginMappedPositionIndexService } from './origin-mapped-position-index.service.js';
import { SpecPointerService } from './spec-pointer.service.js';
import { TransformCommandService } from './transform-command.service.js';
import { TransformEditService } from './transform-edit.service.js';
import { TransformTargetService } from './transform-target.service.js';

const specPointerService = new SpecPointerService();
const transformCommandService = new TransformCommandService(
  new TransformTargetService(specPointerService),
  new TransformEditService(specPointerService, new OriginMappedPositionIndexService()),
  specPointerService,
);

const entryLocation: IConfigLocation = {
  file: 'stainless.yml',
  line: 4,
  column: 7,
  keyPath: 'openapi.transforms[0]',
};

const document: IJsonObject = {
  info: { title: 'Acme', version: '1.0.0', description: 'The Acme API.' },
  tags: ['a', 'b', 'c', 'd'],
  components: {
    schemas: {
      User: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', description: 'The name.' } },
      },
      user_response: { type: 'object' },
      Order: { type: 'object' },
    },
  },
};

/**
 * Runs one command over the shared document.
 *
 * @param command - the command.
 * @param args - its arguments.
 * @returns the outcome.
 */
function run(command: TransformCommand, args: ITransformArgsConfig): ITransformOutcome {
  return transformCommandService.run(
    command,
    args,
    {
      data: document,
      origins: [{ pointerPrefix: '', file: 'openapi.yaml', sourcePointer: '' }],
      configOrigins: [],
    },
    entryLocation,
  );
}

/**
 * Runs a command expected to fail, and returns the failure.
 *
 * @param command - the command.
 * @param args - its arguments.
 * @returns the failure it threw.
 */
function runFailing(
  command: TransformCommand,
  args: ITransformArgsConfig,
): TransformFailedException {
  try {
    run(command, args);
  } catch (error) {
    if (error instanceof TransformFailedException) {
      return error;
    }
    throw error;
  }
  throw new Error('the command did not fail');
}

/**
 * @param outcome - a command's outcome.
 * @param pointer - a node's pointer.
 * @returns the node.
 */
function nodeAt(outcome: ITransformOutcome, pointer: string): JsonValue | undefined {
  return specPointerService.readAt(outcome.data, pointer);
}

/**
 * @param outcome - a command's outcome.
 * @param pointer - an object's pointer.
 * @returns its keys, in order.
 */
function keysAt(outcome: ITransformOutcome, pointer: string): readonly string[] {
  const node = nodeAt(outcome, pointer);
  return typeof node === 'object' && node !== null ? Object.keys(node) : [];
}

/**
 * @param outcome - a command's outcome.
 * @returns the pointers it recorded as written by the entry.
 */
function writtenPointers(outcome: ITransformOutcome): readonly string[] {
  return outcome.configOrigins.map(({ pointerPrefix }) => pointerPrefix);
}

describe('TransformCommandService', () => {
  it('update replaces every match with its own clone and records the entry at each', () => {
    const value: JsonValue = { kind: 'replaced' };
    const outcome = run(TransformCommand.update, {
      target: ['$.components.schemas.User', '$.components.schemas.Order'],
      value,
    });
    const schemas = nodeAt(outcome, '/components');

    expect(schemas).toEqual({
      schemas: {
        User: { kind: 'replaced' },
        user_response: { type: 'object' },
        Order: { kind: 'replaced' },
      },
    });
    expect(writtenPointers(outcome)).toEqual([
      '/components/schemas/User',
      '/components/schemas/Order',
    ]);
    expect(outcome.configOrigins[0]?.location).toEqual(entryLocation);
    expect(document.components).not.toBe(schemas);
  });

  it('update fails on no match and on the document root', () => {
    expect(runFailing(TransformCommand.update, { target: '$.nope', value: 1 }).kind).toBe(
      TransformFailureKind.noMatch,
    );
    expect(runFailing(TransformCommand.update, { target: '$', value: {} }).kind).toBe(
      TransformFailureKind.rootNotUpdatable,
    );
  });

  it('update with template substitutes each target string and refuses a non-string target', () => {
    const outcome = run(TransformCommand.update, {
      target: '$..description',
      value: '[BETA] {{value}}',
      template: true,
    });

    expect(nodeAt(outcome, '/info')).toEqual(
      expect.objectContaining({ description: '[BETA] The Acme API.' }),
    );
    expect(JSON.stringify(outcome.data)).toContain('"description":"[BETA] The name."');
    expect(
      runFailing(TransformCommand.update, { target: '$.tags', value: '{{value}}', template: true })
        .kind,
    ).toBe(TransformFailureKind.notObject);
  });

  it('append pushes onto arrays, each item of a list value, and adds new object properties', () => {
    expect(nodeAt(run(TransformCommand.append, { target: '$.tags', value: 'e' }), '/tags')).toEqual(
      ['a', 'b', 'c', 'd', 'e'],
    );
    expect(
      nodeAt(run(TransformCommand.append, { target: '$.tags', value: ['e', 'f'] }), '/tags'),
    ).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    const outcome = run(TransformCommand.append, {
      target: '$.components.schemas.User.properties',
      value: { id: { type: 'string' } },
    });

    expect(keysAt(outcome, '/components/schemas/User/properties')).toEqual(['name', 'id']);
    expect(writtenPointers(outcome)).toEqual(['/components/schemas/User/properties/id']);
  });

  it('append adding an existing property fails with propertyExists; onto a string with notObject', () => {
    expect(
      runFailing(TransformCommand.append, {
        target: '$.components.schemas.User.properties',
        value: { name: { type: 'string' } },
      }).kind,
    ).toBe(TransformFailureKind.propertyExists);
    expect(runFailing(TransformCommand.append, { target: '$.info.title', value: 'x' }).kind).toBe(
      TransformFailureKind.notObject,
    );
  });

  it('merge deep-merges nested objects, overwrites the rest and refuses a non-object target', () => {
    const outcome = run(TransformCommand.merge, {
      target: '$.components.schemas.User',
      value: { required: ['id'], properties: { name: { 'x-stainless-naming': 'n' } } },
    });

    expect(nodeAt(outcome, '/components/schemas/User')).toEqual({
      type: 'object',
      required: ['id'],
      properties: {
        name: { type: 'string', description: 'The name.', 'x-stainless-naming': 'n' },
      },
    });
    expect(writtenPointers(outcome)).toEqual([
      '/components/schemas/User/required',
      '/components/schemas/User/properties/name/x-stainless-naming',
    ]);
    expect(runFailing(TransformCommand.merge, { target: '$.tags', value: { a: 1 } }).kind).toBe(
      TransformFailureKind.notObject,
    );
  });

  it('a __proto__ key in a value becomes a plain property and pollutes nothing', () => {
    const value: JsonValue = Object.fromEntries([['__proto__', { isPolluted: true }]]);
    const outcome = run(TransformCommand.merge, { target: '$.info', value });
    const info = nodeAt(outcome, '/info');

    expect(Reflect.get({}, 'isPolluted')).toBeUndefined();
    expect(typeof info === 'object' && info !== null && Object.hasOwn(info, '__proto__')).toBe(
      true,
    );
  });

  it('remove deletes several array items in descending index order', () => {
    const outcome = run(TransformCommand.remove, { target: ['$.tags[1]', '$.tags[3]'] });

    expect(nodeAt(outcome, '/tags')).toEqual(['a', 'c']);
  });

  it('remove with keys deletes only those keys; a missed target leaves the document as it was', () => {
    const outcome = run(TransformCommand.remove, {
      target: '$.components.schemas.User.properties.name',
      keys: ['description', 'absent'],
    });

    expect(JSON.stringify(outcome.data)).toContain('"properties":{"name":{"type":"string"}}');
    expect(run(TransformCommand.remove, { target: '$.nope' }).data).toEqual(document);
  });

  it('copy writes a clone to each destination, creating it when its parent exists', () => {
    const outcome = run(TransformCommand.copy, {
      from: '$.components.schemas.User',
      to: ['$.components.schemas.Admin', '$.components.schemas.Order'],
    });
    const user = nodeAt(outcome, '/components/schemas/User');

    expect(nodeAt(outcome, '/components/schemas/Admin')).toEqual(user);
    expect(nodeAt(outcome, '/components/schemas/Order')).toEqual(user);
    expect(nodeAt(outcome, '/components/schemas/Admin')).not.toBe(user);
    expect(writtenPointers(outcome)).toEqual([
      '/components/schemas/Admin',
      '/components/schemas/Order',
    ]);
  });

  it('copy onto a node placed from another file keeps no origin of the node it replaced', () => {
    const outcome = transformCommandService.run(
      TransformCommand.copy,
      { from: '$.components.schemas.User', to: '$.components.schemas.Order' },
      {
        data: document,
        origins: [
          { pointerPrefix: '', file: 'openapi.yaml', sourcePointer: '' },
          {
            pointerPrefix: '/components/schemas/Order',
            file: 'order.yaml',
            sourcePointer: '/Order',
          },
        ],
        configOrigins: [],
      },
      entryLocation,
    );

    expect(outcome.origins.filter(({ file }) => file === 'order.yaml')).toEqual([]);
    expect(outcome.origins).toContainEqual({
      pointerPrefix: '/components/schemas/Order',
      file: 'openapi.yaml',
      sourcePointer: '/components/schemas/User',
    });
  });

  it('copy cannot create an array index and needs exactly one source', () => {
    expect(runFailing(TransformCommand.copy, { from: '$.info.title', to: '$.tags[9]' }).kind).toBe(
      TransformFailureKind.cannotCreateIndex,
    );
    expect(
      runFailing(TransformCommand.copy, { from: '$.components.schemas.*', to: '$.info.x' }).kind,
    ).toBe(TransformFailureKind.notSingleMatch);
  });

  it('remove with keys on a match that is not an object fails with notObject', () => {
    expect(runFailing(TransformCommand.remove, { target: '$.info.title', keys: ['x'] }).kind).toBe(
      TransformFailureKind.notObject,
    );
    expect(runFailing(TransformCommand.remove, { target: '$.tags', keys: ['0'] }).kind).toBe(
      TransformFailureKind.notObject,
    );
  });

  it('move into its own subtree fails rather than losing the node', () => {
    const failure = runFailing(TransformCommand.move, {
      from: '$.components.schemas.User',
      to: '$.components.schemas.User.properties.self',
    });

    expect(failure.kind).toBe(TransformFailureKind.notSingleMatch);
    expect(failure.detail).toContain('inside');
  });

  it('move to an ancestor of its own source fails rather than corrupting the ancestor (UNCONFIRMED, D38)', () => {
    const failure = runFailing(TransformCommand.move, {
      from: '$.components.schemas.User',
      to: '$.components.schemas',
    });

    expect(failure.kind).toBe(TransformFailureKind.notSingleMatch);
    expect(failure.detail).toContain('contains');
  });

  it('move within one parent renames the key in place; across parents it copies and removes', () => {
    const renamed = run(TransformCommand.move, {
      from: '$.components.schemas.user_response',
      to: '$.components.schemas.UserResponse',
    });
    const moved = run(TransformCommand.move, {
      from: '$.components.schemas.Order',
      to: '$.info.order',
    });

    expect(keysAt(renamed, '/components/schemas')).toEqual(['User', 'UserResponse', 'Order']);
    expect(nodeAt(moved, '/components/schemas/Order')).toBeUndefined();
    expect(nodeAt(moved, '/info/order')).toEqual({ type: 'object' });
  });
});
