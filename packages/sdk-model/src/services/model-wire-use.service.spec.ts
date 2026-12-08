import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ModelWireUse } from '../enums/model-wire-use.enum.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A spec whose declared models are each reached from one side of the wire, both sides or neither:
 * through a body, a response, a nested property, a union variant, an `allOf`, a cycle, a stream
 * event, a websocket's client and server events and handshake query, a webhook event and a
 * `param_model` link (TS-2, OD-6).
 */
const wireUseSpecYaml = `openapi: 3.1.0
info: { title: Wire API, version: 1.0.0 }
paths:
  /items:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                bodyOnly: { $ref: '#/components/schemas/BodyOnly' }
                both: { $ref: '#/components/schemas/Both' }
                shape: { oneOf: [{ $ref: '#/components/schemas/Circle' }, { type: string }] }
                base: { $ref: '#/components/schemas/Base' }
                node: { $ref: '#/components/schemas/Node' }
                card: { $ref: '#/components/schemas/Card' }
                wrapper: { type: object, properties: { token: { $ref: '#/components/schemas/Token' } } }
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                properties:
                  responseOnly: { $ref: '#/components/schemas/ResponseOnly' }
                  both: { $ref: '#/components/schemas/Both' }
                  circles: { type: array, items: { $ref: '#/components/schemas/Circle' } }
                  derived: { $ref: '#/components/schemas/Derived' }
                  card: { $ref: '#/components/schemas/Card' }
  /bases:
    post:
      requestBody:
        content:
          application/json:
            schema:
              allOf: [{ $ref: '#/components/schemas/RequestBase' }, { type: object, properties: { note: { type: string } } }]
      responses: { '200': { description: ok } }
  /stream:
    post:
      requestBody:
        content: { application/json: { schema: { $ref: '#/components/schemas/StreamPrompt' } } }
      responses:
        '200':
          description: ok
          content: { text/event-stream: { schema: { $ref: '#/components/schemas/StreamEvent' } } }
webhooks:
  cardCreated:
    post:
      requestBody:
        content: { application/json: { schema: { $ref: '#/components/schemas/CardCreatedEvent' } } }
      responses: { '200': { description: ok } }
components:
  schemas:
    BodyOnly:
      type: object
      properties: { inner: { $ref: '#/components/schemas/Inner' }, gift: { $ref: '#/components/schemas/Gift' } }
    Inner: { type: object, properties: { id: { type: string } } }
    ResponseOnly: { type: object, properties: { id: { type: string } } }
    Both: { type: object, properties: { id: { type: string } } }
    Circle: { type: object, properties: { radius: { type: number } } }
    Base: { type: object, properties: { id: { type: string } } }
    Derived:
      allOf: [{ $ref: '#/components/schemas/Base' }, { type: object, properties: { extra: { type: string } } }]
    Node: { type: object, properties: { children: { type: array, items: { $ref: '#/components/schemas/Node' } } } }
    Card: { type: object, properties: { id: { type: string } } }
    RequestBase: { type: object, properties: { id: { type: string } } }
    CardParams: { type: object, properties: { id: { type: string } } }
    Gift: { type: object, properties: { id: { type: string } } }
    GiftParams: { type: object, properties: { id: { type: string } } }
    Token: { type: object, properties: { id: { type: string } } }
    TokenParams: { type: object, properties: { id: { type: string } } }
    Unreached: { type: object, properties: { id: { type: string } } }
    StreamEvent: { type: object, properties: { type: { type: string } } }
    StreamPrompt: { type: object, properties: { options: { $ref: '#/components/schemas/PromptOptions' } } }
    PromptOptions: { type: object, properties: { prompt: { type: string } } }
    ClientEvent:
      oneOf: [{ $ref: '#/components/schemas/Ping' }]
      discriminator: { propertyName: type }
    ServerEvent:
      oneOf: [{ $ref: '#/components/schemas/Hello' }]
      discriminator: { propertyName: type }
    Ping: { type: object, required: [type], properties: { type: { const: ping } } }
    Hello: { type: object, required: [type], properties: { type: { const: hello } } }
    ConnectQuery: { type: object, properties: { options: { $ref: '#/components/schemas/QueryOptions' } } }
    QueryOptions: { type: object, properties: { model: { type: string } } }
    CardCreatedEvent: { type: object, required: [type], properties: { type: { type: string, const: card.created } } }
`;

/** The config declaring every model of `wireUseSpecYaml`, with one method of each kind. */
const wireUseConfigYaml = `organization: { name: acme }
environments: { production: https://api.acme.example }
targets:
  typescript: { package_name: acme }
client_settings:
  opts:
    webhook_secret: { type: string, nullable: true, read_env: ACME_WEBHOOK_SECRET }
resources:
  items:
    models:
      body_only: BodyOnly
      inner: Inner
      response_only: ResponseOnly
      both: Both
      circle: Circle
      base: Base
      derived: Derived
      node: Node
      card: { openapi_uri: Card, param_model: items.card_params }
      card_params: CardParams
      gift: { openapi_uri: Gift, param_model: items.gift_params }
      gift_params: GiftParams
      token: { openapi_uri: Token, param_model: items.token_params }
      token_params: TokenParams
      request_base: RequestBase
      base_alias: { type: alias, to: items.both }
      unreached: Unreached
      stream_event: StreamEvent
      stream_prompt: StreamPrompt
      prompt_options: PromptOptions
      ping: Ping
      hello: Hello
      query_options: QueryOptions
      card_created_event: CardCreatedEvent
    methods:
      create: post /items
      create_base: post /bases
      connect: { type: websocket, path: /realtime, client_event_schema_uri: ClientEvent, server_event_schema_uri: ServerEvent, query_params_schema_uri: ConnectQuery }
    subresources:
      streams:
        methods:
          stream: { endpoint: post /stream, streaming: { param_discriminator: null } }
  webhooks:
    methods:
      unwrap: { type: webhook_unwrap, event_types: { card.created: cardCreated }, discriminator: type, webhook_key_opt: webhook_secret }
`;

/** One build of the wire-use spec, shared by every test: each reads its own models' uses. */
/**
 * A spec for D113's fix round 2: an envelope `unwrap_response_fields` removes, a model only an error
 * response names, a model nothing names, and a forced model that names another unreached one.
 */
const reachSpecYaml = `openapi: 3.1.0
info: { title: Reach API, version: 1.0.0 }
paths:
  /things/{id}:
    parameters:
      - { name: x-trace, in: header, schema: { $ref: '#/components/schemas/TraceMode' } }
    get:
      operationId: getThing
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses:
        '200':
          description: The thing.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ThingEnvelope' }
        '404':
          description: No thing.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Problem' }
        '409':
          description: A conflict.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/LegacyConflict' }
components:
  schemas:
    Thing: { type: object, properties: { id: { type: string } } }
    ThingEnvelope:
      type: object
      required: [data]
      properties: { data: { $ref: '#/components/schemas/Thing' } }
    Problem: { type: object, properties: { message: { type: string } } }
    Orphan: { type: object, properties: { note: { type: string } } }
    Forced: { type: object, properties: { leaf: { $ref: '#/components/schemas/Leaf' } } }
    Leaf: { type: object, properties: { size: { type: integer } } }
    TraceMode: { type: string, enum: [full, brief] }
    AliasedTarget: { type: object, properties: { label: { type: string } } }
    Conflict: { type: object, properties: { reason: { type: string } } }
    LegacyConflict: { type: object, properties: { reason: { type: string } } }
`;

/** The config of `reachSpecYaml`, unwrapping `data` and forcing `Forced`. */
const reachConfigYaml = `organization: { name: acme }
environments: { production: https://api.acme.example }
settings: { unwrap_response_fields: [data] }
targets:
  typescript: { package_name: acme }
resources:
  things:
    models:
      thing: Thing
      thing_envelope: ThingEnvelope
      problem: Problem
      orphan: Orphan
      forced: { openapi_uri: Forced, force_generation: true }
      leaf: Leaf
      aliased_target: AliasedTarget
      forced_alias: { type: alias, to: things.aliased_target, force_generation: true }
      trace_mode: TraceMode
      conflict: { openapi_uri: Conflict, deduplicate: ['#/components/schemas/LegacyConflict'] }
    methods:
      retrieve: get /things/{id}
`;

const wireUseBuild = buildInlineSdkModel(wireUseSpecYaml, wireUseConfigYaml);

/**
 * Reads the recorded wire use of some declared models.
 *
 * @param names - the models' type names.
 * @returns each name with its `wireUse`, in the order given; `undefined` for a model not built.
 */
async function readWireUses(
  ...names: readonly string[]
): Promise<Array<[string, ModelWireUse | undefined]>> {
  const { model } = await wireUseBuild;
  return names.map((name) => [
    name,
    model.models.find((candidate) => candidate.name === name)?.wireUse,
  ]);
}

describe('ModelWireUseService', () => {
  it('builds the wire-use spec with no Error', async () => {
    const { diagnostics } = await wireUseBuild;

    expect(diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error)).toEqual([]);
  });

  it('a model in a body only is request', async () => {
    expect(await readWireUses('BodyOnly')).toEqual([['BodyOnly', ModelWireUse.request]]);
  });

  it('in a response only is response', async () => {
    expect(await readWireUses('ResponseOnly')).toEqual([['ResponseOnly', ModelWireUse.response]]);
  });

  it('in both is both', async () => {
    expect(await readWireUses('Both')).toEqual([['Both', ModelWireUse.both]]);
  });

  it('a model nested in a request model is request', async () => {
    expect(await readWireUses('Inner')).toEqual([['Inner', ModelWireUse.request]]);
  });

  it('an unreached model is response', async () => {
    expect(await readWireUses('Unreached')).toEqual([['Unreached', ModelWireUse.response]]);
  });

  it('a union variant, a composed model and a model on a cycle take the use of every path', async () => {
    expect(await readWireUses('Circle', 'Base', 'Derived', 'Node')).toEqual([
      ['Circle', ModelWireUse.both],
      ['Base', ModelWireUse.both],
      ['Derived', ModelWireUse.response],
      ['Node', ModelWireUse.request],
    ]);
  });

  it('a flattened body model is not a request use, but the models its fields name are', async () => {
    // As Cloudflare writes `AccountUpdateParams` from the body's fields, with no `AccountParam` (CF-M2c 4).
    expect(await readWireUses('StreamPrompt', 'PromptOptions')).toEqual([
      ['StreamPrompt', ModelWireUse.response],
      ['PromptOptions', ModelWireUse.request],
    ]);
  });

  it('a param_model swap follows the writer at nested positions: an inline object swaps, a declared model field does not', async () => {
    // `TypePositionService` swaps every model a request position names, inline objects included,
    // and declares a model once in the response scope, so a declared model's fields keep the model.
    expect(await readWireUses('Token', 'TokenParams', 'Gift', 'GiftParams')).toEqual([
      ['Token', ModelWireUse.response],
      ['TokenParams', ModelWireUse.request],
      ['Gift', ModelWireUse.request],
      ['GiftParams', ModelWireUse.response],
    ]);
  });

  it('a model a request body composes into its params is request', async () => {
    expect(await readWireUses('RequestBase')).toEqual([['RequestBase', ModelWireUse.request]]);
  });

  it('an alias is reached from nothing, so it is response whatever its target is', async () => {
    expect(await readWireUses('BaseAlias', 'Both')).toEqual([
      ['BaseAlias', ModelWireUse.response],
      ['Both', ModelWireUse.both],
    ]);
  });

  it('a stream event and a webhook event are response', async () => {
    expect(await readWireUses('StreamEvent', 'CardCreatedEvent')).toEqual([
      ['StreamEvent', ModelWireUse.response],
      ['CardCreatedEvent', ModelWireUse.response],
    ]);
  });

  it('a websocket client event and a model in its handshake query are request, a server event response', async () => {
    expect(await readWireUses('Ping', 'QueryOptions', 'Hello')).toEqual([
      ['Ping', ModelWireUse.request],
      ['QueryOptions', ModelWireUse.request],
      ['Hello', ModelWireUse.response],
    ]);
  });

  it('D113: records whether a method reaches each model: a body model and a param_model source count, an alias follows its target', async () => {
    const { model } = await wireUseBuild;
    const reached = (name: string): boolean | undefined =>
      model.models.find((candidate) => candidate.name === name)?.isReachedByMethod;

    expect(['Unreached', 'StreamPrompt', 'Token', 'BaseAlias', 'Both'].map(reached)).toEqual([
      false,
      true,
      true,
      true,
      true,
    ]);
  });

  it('D113: a forced alias keeps its target, as isReachedByMethod follows an alias to its target', async () => {
    const { model } = await buildInlineSdkModel(reachSpecYaml, reachConfigYaml);
    const forcedReached = (name: string): boolean | undefined =>
      model.models.find((candidate) => candidate.name === name)?.isReachedByForcedModel;

    expect(['ForcedAlias', 'AliasedTarget'].map(forcedReached)).toEqual([true, true]);
  });

  it('D113 fix round 3: a path-item parameter and a deduplicated copy an operation names reach their models', async () => {
    const { model } = await buildInlineSdkModel(reachSpecYaml, reachConfigYaml);
    const reached = (name: string): boolean | undefined =>
      model.models.find((candidate) => candidate.name === name)?.isReachedByMethod;

    expect(['TraceMode', 'Conflict'].map(reached)).toEqual([true, true]);
  });

  it('D113 fix round 2: an unwrapped envelope and an error-only model are reached; a forced model reaches its references', async () => {
    const { model } = await buildInlineSdkModel(reachSpecYaml, reachConfigYaml);
    const facts = ['Thing', 'ThingEnvelope', 'Problem', 'Orphan', 'Forced', 'Leaf'].map((name) => {
      const definition = model.models.find((candidate) => candidate.name === name);
      return [name, definition?.isReachedByMethod, definition?.isReachedByForcedModel];
    });

    expect(facts).toEqual([
      ['Thing', true, false],
      ['ThingEnvelope', true, false],
      ['Problem', true, false],
      ['Orphan', false, false],
      ['Forced', false, true],
      ['Leaf', false, true],
    ]);
  });

  it('a request names a param_model in its place, as the writer writes it', async () => {
    expect(await readWireUses('Card', 'CardParams')).toEqual([
      ['Card', ModelWireUse.response],
      ['CardParams', ModelWireUse.request],
    ]);
  });
});
