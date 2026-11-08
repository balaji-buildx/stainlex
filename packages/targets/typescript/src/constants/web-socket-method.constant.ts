import {
  type IClientModel,
  type IResourceModel,
  type ISdkModel,
  type IWebSocketMethodModel,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import { typescriptTarget } from './typescript-target.constant.js';

/** The declared kind of a websocket method's event and query types, as findings name it (F14). */
export const webSocketTypeKind = 'websocket type';

/**
 * Finds the websocket method the TypeScript SDK writes for one resource (F14).
 *
 * @param resource - a resource the SDK writes.
 * @returns its websocket method, or `null` when it has none or the method's own `skip` or `only`
 *   leaves TypeScript out.
 */
export const findWrittenWebSocketMethod = ({
  webSocketMethod,
}: IResourceModel): IWebSocketMethodModel | null =>
  webSocketMethod === null || webSocketMethod.excludedTargets.includes(typescriptTarget)
    ? null
    : webSocketMethod;

/**
 * Whether one of some resources, or one of theirs below, is written with a websocket method.
 *
 * @param resources - sibling resources.
 * @returns `true` when a resource TypeScript writes has a written websocket method. A resource
 *   TypeScript leaves out takes its sub-resources with it, as the layout does.
 */
const hasWrittenWebSocketMethodIn = (resources: readonly IResourceModel[]): boolean =>
  resources.some(
    (resource) =>
      !resource.excludedTargets.includes(typescriptTarget) &&
      (findWrittenWebSocketMethod(resource) !== null ||
        hasWrittenWebSocketMethodIn(resource.subresources)),
  );

/**
 * Whether the TypeScript SDK has a written websocket method: the one rule that decides whether the
 * WebSocket runtime ships, the WebSocket classes are written and `package.json` declares `ws` (D23,
 * MB-6, Review Focus 4).
 *
 * @param model - the SDK model, as the pipeline builds it: the writer and the package files read the
 *   same answer from it.
 * @returns `true` when a written resource has a websocket method TypeScript does not leave out.
 */
export const hasWrittenWebSocketMethod = (model: ISdkModel): boolean =>
  hasWrittenWebSocketMethodIn(model.resources);

/**
 * Whether the browser class, `<Resource>WebSocket` in `websocket.ts`, is written beside the Node
 * one: only when a browser can send every credential the client holds (F14 contract 4).
 *
 * @param client - the client model, whose security schemes the options supply.
 * @returns `true` for an unauthenticated client, or one whose every scheme is an API key in the
 *   query, which travels in the handshake URL.
 * @remarks
 * - A browser's `WebSocket` cannot set handshake headers, so a bearer, basic, OAuth2 or header API
 *   key client gets the Node class alone.
 * - F14 contract 4 also names `Sec-WebSocket-Protocol` auth. The SDK model has no scheme kind for
 *   it, and the runtime's browser socket passes no subprotocols, so such a client gets no browser
 *   class (UNCONFIRMED, D38: not modelled).
 * - The TypeScript writer refuses an API key in the query for now (`ClientShapeService`), so in
 *   practice only an unauthenticated client gets the browser class.
 */
export const isBrowserWebSocketWritten = ({ securitySchemes }: IClientModel): boolean =>
  securitySchemes.every(
    ({ kind, apiKeyLocation }) =>
      kind === SecuritySchemeKind.apiKey && apiKeyLocation === ParameterLocation.query,
  );
