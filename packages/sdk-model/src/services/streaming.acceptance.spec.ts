import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { StreamFormat } from '../enums/stream-format.enum.js';
import { StreamingAction } from '../enums/streaming-action.enum.js';
import { StreamingMatch } from '../enums/streaming-match.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A spec of streaming endpoints (F14): a dual-mode create whose JSON response is chosen first, an
 * always-streaming union-bodied endpoint, a JSON Lines download and a plain JSON one.
 */
const streamingSpec = `openapi: 3.1.0
info: { title: Streams, version: 1.0.0 }
components:
  schemas:
    Event: { type: object, properties: { type: { type: string } } }
    Message: { type: object, properties: { id: { type: string } } }
paths:
  /messages:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { model: { type: string }, stream: { type: boolean } } }
      responses:
        '200':
          description: ok
          content:
            application/json: { schema: { $ref: '#/components/schemas/Message' } }
            text/event-stream: { schema: { type: string } }
  /complete:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { prompt: { type: string }, stream: { type: boolean } } }
      responses:
        '200':
          description: ok
          content:
            text/event-stream: { schema: { $ref: '#/components/schemas/Event' } }
  /union:
    post:
      requestBody:
        content:
          application/json:
            schema:
              oneOf:
                - { type: object, properties: { a: { type: string } } }
                - { type: object, properties: { b: { type: string } } }
      responses: { '200': { description: ok, content: { text/event-stream: { schema: { type: string } } } } }
  /results:
    get:
      responses: { '200': { description: ok, content: { application/x-jsonl: { schema: { $ref: '#/components/schemas/Event' } } } } }
  /plain:
    get:
      responses: { '200': { description: ok, content: { application/json: { schema: { $ref: '#/components/schemas/Message' } } } } }
`;

/** Writes a config of the `messages` resource, with the given methods and top-level keys. */
function writeConfig(methodsYaml: string, topLevelYaml = ''): string {
  return `organization: { name: acme }
environments: { production: https://api.acme.example }
${topLevelYaml}resources:
  messages:
    models: { event: Event, message: Message }
    methods:
${methodsYaml}`;
}

/** The config of every streaming method shape this spec tests. */
const streamingConfig = writeConfig(`      create:
        endpoint: post /messages
        streaming:
          param_discriminator: stream
          params_type_name: MessageCreateParams
          stream_event_model: messages.event
          skip: [node]
      complete:
        endpoint: post /complete
        streaming: { param_discriminator: stream }
      tail:
        endpoint: post /union
        streaming: { param_discriminator: null }
      results: get /results
      plain: get /plain
`);

/** The `messages` method of this name, or `undefined` when it was left out. */
function findMethod(model: ISdkModel, name: string): IMethodModel | undefined {
  return model.resources[0]?.methods.find((candidate) => candidate.name === name);
}

/** The `messages` method of this name, which must have been built. */
function requireMethod(model: ISdkModel, name: string): IMethodModel {
  const method = findMethod(model, name);
  if (method === undefined) {
    throw new Error(`messages.${name} was not built`);
  }
  return method;
}

/** The findings of one code. */
function findingsOf(diagnostics: readonly IDiagnostic[], code: string): IDiagnostic[] {
  return diagnostics.filter((diagnostic) => diagnostic.code === code);
}

/** Builds the model of the streaming spec with one `create` method and a top-level block. */
async function buildWithHandlers(topLevelYaml: string): Promise<{
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
}> {
  return buildInlineSdkModel(
    streamingSpec,
    writeConfig(
      `      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: P } }
      complete: post /complete
      tail: post /union
      results: get /results
      plain: get /plain
`,
      topLevelYaml,
    ),
  );
}

describe('streaming methods (F14)', () => {
  it('{param_discriminator: stream} gives format sse and discriminator stream', async () => {
    const { model } = await buildInlineSdkModel(streamingSpec, streamingConfig);

    expect(requireMethod(model, 'create').streaming).toEqual({
      isConfigured: true,
      format: StreamFormat.sse,
      paramDiscriminator: 'stream',
      paramsBaseName: 'MessageCreateParams',
      eventType: {
        kind: TypeReferenceKind.model,
        name: 'Event',
        isNullable: false,
        isEmptyObject: false,
      },
      eventTypeName: null,
      excludedTargets: ['typescript'],
    });
  });

  it('a jsonl response without streaming is format jsonl (MB-1)', async () => {
    const { model } = await buildInlineSdkModel(streamingSpec, streamingConfig);

    expect(requireMethod(model, 'results').streaming).toEqual({
      isConfigured: false,
      format: StreamFormat.jsonl,
      paramDiscriminator: null,
      paramsBaseName: null,
      eventType: {
        kind: TypeReferenceKind.model,
        name: 'Event',
        isNullable: false,
        isEmptyObject: false,
      },
      eventTypeName: null,
      excludedTargets: [],
    });
  });

  it('a JSON method without a streaming block does not stream', async () => {
    const { model } = await buildInlineSdkModel(streamingSpec, streamingConfig);

    expect(requireMethod(model, 'plain').streaming).toBeNull();
  });

  it('no params_type_name raises CannotInferParamsName', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(streamingSpec, streamingConfig);
    const complete = requireMethod(model, 'complete');

    expect(complete.streaming).toMatchObject({
      format: StreamFormat.sse,
      paramDiscriminator: 'stream',
      paramsBaseName: complete.paramsTypeName,
      eventType: { kind: TypeReferenceKind.model, name: 'Event' },
    });
    expect(complete.paramsTypeName).toBe('MessageCompleteParams');
    expect(findingsOf(diagnostics, 'Streaming/CannotInferParamsName')).toMatchObject([
      {
        severity: 'note',
        location: { config: { keyPath: 'resources.messages.methods.complete.streaming' } },
      },
    ]);
  });

  it('union params raise UnsupportedParamsStructure', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(streamingSpec, streamingConfig);

    expect(findMethod(model, 'tail')).toBeUndefined();
    expect(findingsOf(diagnostics, 'Streaming/UnsupportedParamsStructure')).toMatchObject([
      {
        severity: 'error',
        location: { config: { keyPath: 'resources.messages.methods.tail.streaming' } },
      },
    ]);
    expect(
      findingsOf(diagnostics, 'Endpoint/NotConfigured').filter(({ message }) =>
        message.includes('/union'),
      ),
    ).toEqual([]);
  });

  it('an always-streaming method raises no CannotInferParamsName and types events by the stream schema', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      streamingSpec,
      writeConfig(`      complete: { endpoint: post /complete, streaming: { param_discriminator: null } }
      create: post /messages
      tail: post /union
      results: get /results
      plain: get /plain
`),
    );

    expect(requireMethod(model, 'complete').streaming).toMatchObject({
      format: StreamFormat.sse,
      paramDiscriminator: null,
      eventType: { kind: TypeReferenceKind.model, name: 'Event' },
    });
    expect(findingsOf(diagnostics, 'Streaming/CannotInferParamsName')).toEqual([]);
  });

  it('the dual-mode event type is the event-stream schema, not the JSON response chosen first', async () => {
    const { model } = await buildWithHandlers('');

    expect(requireMethod(model, 'create').streaming?.eventType).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
    });
  });

  it('a streaming block type: jsonl wins over the event-stream response', async () => {
    const { model } = await buildInlineSdkModel(
      streamingSpec,
      writeConfig(`      complete: { endpoint: post /complete, streaming: { type: jsonl, param_discriminator: null } }
      create: post /messages
      tail: post /union
      results: get /results
      plain: get /plain
`),
    );

    expect(requireMethod(model, 'complete').streaming?.format).toBe(StreamFormat.jsonl);
  });

  it('stream_event_model messages.event resolves', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(streamingSpec, streamingConfig);

    expect(requireMethod(model, 'create').streaming?.eventType).toEqual({
      kind: TypeReferenceKind.model,
      name: 'Event',
      isNullable: false,
      isEmptyObject: false,
    });
    expect(findingsOf(diagnostics, 'Model/NotFound')).toEqual([]);
  });

  it('an unknown stream_event_model is Model/NotFound and the stream schema types the events', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      streamingSpec,
      writeConfig(`      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: P, stream_event_model: messages.nothing } }
      complete: post /complete
      tail: post /union
      results: get /results
      plain: get /plain
`),
    );

    expect(findingsOf(diagnostics, 'Model/NotFound')).toMatchObject([
      {
        severity: 'error',
        location: {
          config: { keyPath: 'resources.messages.methods.create.streaming.stream_event_model' },
        },
      },
    ]);
    expect(requireMethod(model, 'create').streaming?.eventType).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
    });
  });

  it('a streaming block without param_discriminator fails validation', async () => {
    await expect(
      buildInlineSdkModel(
        streamingSpec,
        writeConfig(`      complete: { endpoint: post /complete, streaming: {} }
      create: post /messages
      tail: post /union
      results: get /results
      plain: get /plain
`),
      ),
    ).rejects.toThrow(
      "Config/SchemaViolation: resources.messages.methods.complete.streaming.param_discriminator: must have required property 'param_discriminator'",
    );
  });
});

describe('streaming handlers (F14, M2-Q41)', () => {
  it('no on_event gives one fallthrough yield', async () => {
    const { model, diagnostics } = await buildWithHandlers('');

    expect(model.streamingHandlers).toEqual([
      {
        match: StreamingMatch.fallthrough,
        eventTypes: [],
        dataStartsWith: null,
        action: StreamingAction.yield,
        errorProperty: null,
      },
    ]);
    expect(diagnostics.filter(({ code }) => code.startsWith('Streaming/'))).toEqual([]);
  });

  it('an empty on_event gives one fallthrough yield', async () => {
    const { model } = await buildWithHandlers('streaming: { on_event: [] }\n');

    expect(model.streamingHandlers).toMatchObject([
      { match: StreamingMatch.fallthrough, action: StreamingAction.yield },
    ]);
  });

  it('infers kind from event_type and data_starts_with, and reads every field in order', async () => {
    const { model, diagnostics } = await buildWithHandlers(`streaming:
  on_event:
    - { event_type: [ping, keepalive], handle: continue }
    - { event_type: error, handle: error, error_property: error }
    - { data_starts_with: '[DONE]', handle: done }
    - { kind: fallthrough, handle: yield }
`);

    expect(model.streamingHandlers).toEqual([
      {
        match: StreamingMatch.event,
        eventTypes: ['ping', 'keepalive'],
        dataStartsWith: null,
        action: StreamingAction.continue,
        errorProperty: null,
      },
      {
        match: StreamingMatch.event,
        eventTypes: ['error'],
        dataStartsWith: null,
        action: StreamingAction.error,
        errorProperty: 'error',
      },
      {
        match: StreamingMatch.data,
        eventTypes: [],
        dataStartsWith: '[DONE]',
        action: StreamingAction.done,
        errorProperty: null,
      },
      {
        match: StreamingMatch.fallthrough,
        eventTypes: [],
        dataStartsWith: null,
        action: StreamingAction.yield,
        errorProperty: null,
      },
    ]);
    expect(diagnostics.filter(({ code }) => code.startsWith('Streaming/'))).toEqual([]);
  });

  it('event_type: null alone is an event handler for events with no event line', async () => {
    const { model } = await buildWithHandlers(`streaming:
  on_event:
    - { event_type: null, handle: yield }
`);

    expect(model.streamingHandlers).toMatchObject([
      { match: StreamingMatch.event, eventTypes: [null] },
    ]);
  });

  it('an empty event_type list fails validation, so no handler matches on no types', async () => {
    await expect(
      buildWithHandlers(`streaming:
  on_event:
    - { event_type: [], handle: yield }
`),
    ).rejects.toThrow(
      'Config/SchemaViolation: streaming.on_event[0].event_type: must NOT have fewer than 1 items',
    );
  });

  it.each([
    ['kind: event without event_type', '{ kind: event, handle: yield }', 'event_type'],
    ['kind: data without data_starts_with', '{ kind: data, handle: done }', 'data_starts_with'],
  ])('%s fails validation', async (_case, handler, key) => {
    await expect(
      buildWithHandlers(`streaming:
  on_event:
    - ${handler}
`),
    ).rejects.toThrow(
      `Config/SchemaViolation: streaming.on_event[0].${key}: must have required property '${key}'`,
    );
  });

  it('two fallthroughs warn and both are ignored (OD-30)', async () => {
    const { model, diagnostics } = await buildWithHandlers(`streaming:
  on_event:
    - { event_type: message, handle: yield }
    - { kind: fallthrough, handle: yield }
    - { kind: fallthrough, handle: done }
`);
    const findings = findingsOf(diagnostics, 'Streaming/DuplicateFallthroughEvents');

    expect(findings).toMatchObject([
      { severity: 'warning', location: { config: { keyPath: 'streaming.on_event[2]' } } },
    ]);
    expect(findings[0]?.message).toContain('every fallthrough handler is ignored');
    expect(model.streamingHandlers).toEqual([
      {
        match: StreamingMatch.event,
        eventTypes: ['message'],
        dataStartsWith: null,
        action: StreamingAction.yield,
        errorProperty: null,
      },
    ]);
  });

  it('event_type error twice warns and both handlers are ignored (OD-30)', async () => {
    const { model, diagnostics } = await buildWithHandlers(`streaming:
  on_event:
    - { event_type: error, handle: error }
    - { event_type: [message, error], handle: yield }
    - { kind: fallthrough, handle: yield }
`);
    const findings = findingsOf(diagnostics, 'Streaming/ConflictingEventTypeHandling');

    expect(findings).toMatchObject([
      { severity: 'warning', location: { config: { keyPath: 'streaming.on_event[1]' } } },
    ]);
    expect(findings[0]?.message).toContain('event type error');
    expect(findings[0]?.message).toContain('every handler of it is ignored');
    expect(model.streamingHandlers).toMatchObject([
      { match: StreamingMatch.fallthrough, action: StreamingAction.yield },
    ]);
  });

  it('dropping the overlapping handlers can leave no yield, which warns', async () => {
    const { model, diagnostics } = await buildWithHandlers(`streaming:
  on_event:
    - { data_starts_with: '[DONE]', handle: done }
    - { kind: fallthrough, handle: yield }
    - { kind: fallthrough, handle: yield }
`);

    expect(model.streamingHandlers).toMatchObject([{ match: StreamingMatch.data }]);
    expect(findingsOf(diagnostics, 'Streaming/NoYieldHandler')).toMatchObject([
      { severity: 'warning' },
    ]);
  });

  it('keeps only the key a handler matches on', async () => {
    const { model } = await buildWithHandlers(`streaming:
  on_event:
    - { kind: data, data_starts_with: '[DONE]', event_type: done, handle: done }
    - { kind: fallthrough, event_type: x, handle: yield }
`);

    expect(model.streamingHandlers).toMatchObject([
      { match: StreamingMatch.data, eventTypes: [], dataStartsWith: '[DONE]' },
      { match: StreamingMatch.fallthrough, eventTypes: [], dataStartsWith: null },
    ]);
  });

  it('no yield warns', async () => {
    const { diagnostics } = await buildWithHandlers(`streaming:
  on_event:
    - { data_starts_with: '[DONE]', handle: done }
    - { kind: fallthrough, handle: continue }
`);

    expect(findingsOf(diagnostics, 'Streaming/NoYieldHandler')).toMatchObject([
      { severity: 'warning', location: { config: { keyPath: 'streaming.on_event' } } },
    ]);
  });
});

/** A spec with an endpoint, a discriminated event union for a socket, and one 3.1 webhook. */
const variantsSpec = `openapi: 3.1.0
info: { title: Variants, version: 1.0.0 }
components:
  schemas:
    Ping: { type: object, required: [type], properties: { type: { type: string, enum: [ping] } } }
    Pong: { type: object, required: [type], properties: { type: { type: string, enum: [pong] } } }
    SocketEvent:
      oneOf: [{ $ref: '#/components/schemas/Ping' }, { $ref: '#/components/schemas/Pong' }]
      discriminator: { propertyName: type }
paths:
  /messages:
    post:
      responses: { '200': { description: ok, content: { application/json: { schema: { type: object, properties: { id: { type: string } } } } } } }
webhooks:
  pinged:
    post:
      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Ping' } } } }
      responses: { '200': { description: ok } }
`;

describe('a streaming block on a method that is not http (F14, P1)', () => {
  /** Builds the variants spec with `create` and the given extra method lines. */
  async function buildVariant(methodLines: string): Promise<readonly IDiagnostic[]> {
    const { diagnostics } = await buildInlineSdkModel(
      variantsSpec,
      `organization: { name: acme }
environments: { production: https://api.acme.example }
resources:
  messages:
    methods:
      create: post /messages
${methodLines}`,
    );
    return diagnostics.filter(
      ({ location }) => location.config?.keyPath === 'resources.messages.methods.other.streaming',
    );
  }

  it('an alias streaming block is Config/NotYetHonoured', async () => {
    const findings = await buildVariant(
      '      other: { type: alias, to: create, streaming: { param_discriminator: null } }\n',
    );

    expect(findings.map(({ code, severity }) => [code, severity])).toEqual([
      ['Config/NotYetHonoured', 'error'],
    ]);
  });

  it('a websocket streaming block is Config/KeyNotApplicable', async () => {
    const findings = await buildVariant(
      '      other: { type: websocket, path: /socket, client_event_schema_uri: SocketEvent, server_event_schema_uri: SocketEvent, streaming: { param_discriminator: null } }\n',
    );

    expect(findings.map(({ code, severity }) => [code, severity])).toEqual([
      ['Config/KeyNotApplicable', 'error'],
    ]);
  });

  it('a webhook_unwrap streaming block is Config/KeyNotApplicable', async () => {
    const findings = await buildVariant(
      '      other: { type: webhook_unwrap, streaming: { param_discriminator: null } }\n',
    );

    expect(findings.map(({ code, severity }) => [code, severity])).toEqual([
      ['Config/KeyNotApplicable', 'error'],
    ]);
  });
});

/**
 * A spec for the streaming names (F14, task 73): an inline event object with a nested object, and a
 * second resource's model that a `stream_event_model` link may not reach.
 */
const namingSpec = `openapi: 3.1.0
info: { title: Streams, version: 1.0.0 }
components:
  schemas:
    Event: { type: object, properties: { type: { type: string } } }
    Message: { type: object, properties: { id: { type: string } } }
    OtherEvent: { type: object, properties: { kind: { type: string } } }
paths:
  /messages:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { model: { type: string }, stream: { type: boolean } } }
      responses:
        '200':
          description: ok
          content:
            application/json: { schema: { $ref: '#/components/schemas/Message' } }
            text/event-stream:
              schema: { type: object, properties: { delta: { type: object, properties: { text: { type: string } } } } }
  /complete:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { prompt: { type: string }, stream: { type: boolean } } }
      responses:
        '200': { description: ok, content: { text/event-stream: { schema: { $ref: '#/components/schemas/Event' } } } }
`;

/** Builds the naming spec with the given `messages` methods. */
async function buildNaming(methodsYaml: string): Promise<{
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
}> {
  return buildInlineSdkModel(
    namingSpec,
    `organization: { name: acme }
environments: { production: https://api.acme.example }
resources:
  messages:
    models: { event: Event, message: Message }
    methods:
${methodsYaml}  others:
    models: { other_event: OtherEvent }
`,
  );
}

describe('streaming names (F14, task 73)', () => {
  it('an inline event schema is named <Resource><Method>StreamEvent, with its nested objects named under it', async () => {
    const { model } = await buildNaming(
      '      create: { endpoint: post /messages, streaming: { param_discriminator: stream } }\n',
    );
    const streaming = requireMethod(model, 'create').streaming;

    expect(streaming?.eventTypeName).toBe('MessageCreateStreamEvent');
    expect(streaming?.eventType).toMatchObject({
      kind: TypeReferenceKind.object,
      properties: [
        {
          type: {
            kind: TypeReferenceKind.object,
            nestedName: { parentNames: ['MessageCreateStreamEvent'], name: 'Delta' },
          },
        },
      ],
    });
  });

  it('a model event type has no event type name', async () => {
    const { model } = await buildNaming(
      '      complete: { endpoint: post /complete, streaming: { param_discriminator: null } }\n',
    );

    expect(requireMethod(model, 'complete').streaming?.eventTypeName).toBeNull();
  });

  it('the inferred params base name does not collide with the params type it is', async () => {
    const { model, diagnostics } = await buildNaming(
      '      create: { endpoint: post /messages, streaming: { param_discriminator: stream } }\n',
    );

    expect(requireMethod(model, 'create').streaming?.paramsBaseName).toBe('MessageCreateParams');
    expect(findingsOf(diagnostics, 'Name/Collision')).toEqual([]);
  });

  it('a params_type_name another dual-mode method claimed is Name/Collision, and every split name moves to the next free base', async () => {
    const { model, diagnostics } = await buildNaming(
      [
        '      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: Chat } }',
        '      complete: { endpoint: post /complete, streaming: { param_discriminator: stream, params_type_name: Chat } }',
        '',
      ].join('\n'),
    );

    expect(requireMethod(model, 'create').streaming?.paramsBaseName).toBe('Chat');
    expect(requireMethod(model, 'complete').streaming?.paramsBaseName).toBe('Chat2');
    expect(findingsOf(diagnostics, 'Name/Collision')).toMatchObject([
      {
        severity: 'warning',
        message:
          'The streaming params types of messages.complete would be based on Chat, whose names another inferred type already has, so they are based on Chat2.',
      },
    ]);
  });

  it('a params_type_name a declared model has is Model/GeneratedNameClash, and the name is kept', async () => {
    const { model, diagnostics } = await buildNaming(
      '      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: Message } }\n',
    );

    expect(requireMethod(model, 'create').streaming?.paramsBaseName).toBe('Message');
    expect(findingsOf(diagnostics, 'Model/GeneratedNameClash')).toMatchObject([
      {
        severity: 'error',
        message:
          'The streaming params types of messages.create are based on Message, and Message is a declared model already.',
      },
    ]);
  });

  it('a stream_event_model in another resource is Model/NotFound, and the stream schema types the events', async () => {
    const { model, diagnostics } = await buildNaming(
      '      complete: { endpoint: post /complete, streaming: { param_discriminator: null, stream_event_model: others.other_event } }\n',
    );

    expect(findingsOf(diagnostics, 'Model/NotFound')).toMatchObject([
      {
        severity: 'error',
        message:
          "resources.messages.methods.complete.streaming.stream_event_model links to others.other_event, which is not a declared model of the method's resource, messages.",
        location: {
          config: { keyPath: 'resources.messages.methods.complete.streaming.stream_event_model' },
        },
      },
    ]);
    expect(requireMethod(model, 'complete').streaming?.eventType).toMatchObject({
      kind: TypeReferenceKind.model,
      name: 'Event',
    });
  });
});
