import type { ISdkModel, IWebSocketMethodModel } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import {
  browserWebSocketFileName,
  nodeWebSocketFileName,
} from '../constants/resource-file-paths.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import {
  declaresEventProperty,
  isObjectEventType,
} from '../constants/web-socket-event-shape.constant.js';
import {
  findWrittenWebSocketMethod,
  isBrowserWebSocketWritten,
} from '../constants/web-socket-method.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { IWebSocketClassFile } from '../interfaces/i-web-socket-class-file.js';
import type { IWebSocketClassScope } from '../interfaces/i-web-socket-class-scope.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { ResourceTypeDeclarationService } from './resource-type-declaration.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The generated client file, whose class the WebSocket classes take. */
const clientFilePath = 'src/client.ts';

/** The WebSocket runtime files the classes import (task 76). */
const connectionFilePath = 'src/core/websocket.ts';
const socketTypesFilePath = 'src/internal/ws/socket.ts';
const nodeSocketFilePath = 'src/internal/ws/node-socket.ts';
const browserSocketFilePath = 'src/internal/ws/browser-socket.ts';

/** The `ws` package, an optional peer dependency that only `ws.ts` imports (D23). */
const wsPackageName = 'ws';

/** The namespace `ws.ts` imports the `ws` package as, as OA's `ws.ts` does (WS-M2b 2). */
const wsNamespace = 'WS';

/** The query type of a websocket method without `query_params_schema_uri`: the runtime's default. */
const defaultQueryTypeName = 'Record<string, unknown>';

/** A path parameter in a websocket method's `path`, such as `{session_id}`. */
const pathParameterPattern = /\{[^}]*\}/;

/**
 * Writes each written resource's WebSocket classes (F14, MB-8): the Node class `<Resource>WS` in
 * `ws.ts`, and the browser class `<Resource>WebSocket` in `websocket.ts` when a browser can send the
 * client's credentials (F14 contract 4).
 *
 * @remarks
 * - Each class extends the runtime's `WebSocketConnection` (task 76) with the resource's event
 *   unions, the server events' discriminator and the handshake query, which the resource file
 *   declares, and overrides only `openSocket`: the Node class with the `ws` package's `WebSocket`,
 *   the browser class with the global one.
 * - Only `ws.ts` imports `ws`, and no generated file imports either class file, so the SDK's root
 *   import never loads `ws` (Review Focus 4; OA re-exports only option types, WS-M2b 2).
 * - `listWebSocketShapes` refuses what would not compile: a path with path parameters (the classes
 *   take the client and the connection options only), server events or a query the runtime's type
 *   parameters do not accept, and a type name another type already has.
 */
export class WebSocketFileService {
  /**
   * @param resourceLayoutService - places the class files and writes import specifiers.
   * @param typeScriptNamingService - names the classes and the types they use.
   * @param sourceFileRendererService - describes the imports and doc comments.
   * @param resourceTypeDeclarationService - names the event and query types the resource file
   *   declares, and the other types the SDK declares.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly resourceTypeDeclarationService: ResourceTypeDeclarationService,
  ) {}

  /**
   * Builds one written resource's WebSocket class files.
   *
   * @param location - the resource and where it goes.
   * @param model - the SDK model, for the client and the casing.
   * @returns `ws.ts`, then `websocket.ts` when the browser class is written; none when the resource
   *   has no written websocket method.
   */
  buildWebSocketFiles(location: IResourceLocation, model: ISdkModel): ITypeScriptSourceFile[] {
    const method = findWrittenWebSocketMethod(location.resource);
    if (method === null) {
      return [];
    }
    const names = this.typeScriptNamingService.toWebSocketNames(
      location.className,
      method,
      model.casing,
    );
    const nodePath = this.resourceLayoutService.toWebSocketFilePath(
      location,
      nodeWebSocketFileName,
    );
    const classFiles: IWebSocketClassFile[] = [
      {
        path: nodePath,
        className: names.nodeClassName,
        runtimeNote: 'It runs on Node and needs the `ws` package.',
        socketImports: [
          this.sourceFileRendererService.buildNamespaceImport(wsPackageName, wsNamespace),
          this.importFrom(nodePath, nodeSocketFilePath, ['openNodeSocket']),
        ],
        openSocketParameters:
          'url: URL, headers: Record<string, string>, listeners: WebSocketSocketListeners',
        openSocketReturn: `return openNodeSocket(${wsNamespace}.WebSocket, url, headers, listeners);`,
      },
    ];
    if (isBrowserWebSocketWritten(model.client)) {
      const browserPath = this.resourceLayoutService.toWebSocketFilePath(
        location,
        browserWebSocketFileName,
      );
      classFiles.push({
        path: browserPath,
        className: names.browserClassName,
        runtimeNote: "It runs on the runtime's global `WebSocket`, as in a browser.",
        socketImports: [this.importFrom(browserPath, browserSocketFilePath, ['openBrowserSocket'])],
        openSocketParameters:
          'url: URL, _headers: Record<string, string>, listeners: WebSocketSocketListeners',
        openSocketReturn: 'return openBrowserSocket(url, listeners);',
      });
    }
    const scope: IWebSocketClassScope = {
      location,
      method,
      names,
      clientClassName: model.client.className,
    };
    return classFiles.map((classFile) => this.buildClassFile(classFile, scope));
  }

  /**
   * Lists what the written resources' websocket methods cannot be written with, resource by
   * resource:
   * - a path with path parameters, which neither class could fill;
   * - server events that are not all objects declaring the discriminator, or a query that is not
   *   an object, which the runtime's `WebSocketConnection` cannot be typed with;
   * - an event or query type name another written type already has, which would declare or export
   *   one name twice.
   *
   * @param locations - every written resource.
   * @param model - the SDK model, as the writer writes it: its declared models, and its methods'
   *   inferred type names.
   * @returns the shapes, in resource order, each at its method's config key; none for an SDK
   *   without a written websocket method.
   */
  listWebSocketShapes(
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): IUnwritableShape[] {
    const typeNames = locations.flatMap((location) =>
      this.resourceTypeDeclarationService
        .listWebSocketTypes(location, model)
        .map(({ name }) => name),
    );
    const takenNames = new Set([
      ...this.listOtherTypeNames(locations, model),
      ...typeNames.filter((name, index) => typeNames.indexOf(name) !== index),
    ]);
    return locations.flatMap((location) => {
      const method = findWrittenWebSocketMethod(location.resource);
      if (method === null) {
        return [];
      }
      const subject = `websocket method ${[...location.names, method.name].join('.')}`;
      const toShape = (kind: UnwritableShapeKind, problem: string): IUnwritableShape =>
        toUnwritableShape(kind, null, `${subject}: ${problem}`, method.configKeyPath);
      const clashingNames = this.resourceTypeDeclarationService
        .listWebSocketTypes(location, model)
        .filter(({ name }) => takenNames.has(name));
      return [
        ...(pathParameterPattern.test(method.path)
          ? [
              toShape(
                UnwritableShapeKind.webSocketPathParameter,
                `its path ${method.path} has path parameters, which the WebSocket classes cannot fill`,
              ),
            ]
          : []),
        ...this.listEventProblems(method, model).map((problem) =>
          toShape(UnwritableShapeKind.webSocketEventShape, problem),
        ),
        ...clashingNames.map(({ name }) =>
          toShape(
            UnwritableShapeKind.webSocketTypeNameClash,
            `its type name ${name} is a name another type already has`,
          ),
        ),
      ];
    });
  }

  /**
   * Says what about a method's event and query types the runtime's `WebSocketConnection` cannot be
   * typed with: `ServerEvent extends object`, `Discriminator extends keyof ServerEvent` and
   * `Query extends object` (task 76).
   *
   * @param method - the written websocket method.
   * @param model - the SDK model, whose declared models a model reference is read through.
   * @returns the problems, worded to follow the method; none when both types fit.
   */
  private listEventProblems(method: IWebSocketMethodModel, model: ISdkModel): string[] {
    const { serverEvent, serverDiscriminator, query } = method;
    const isServerEventTyped =
      isObjectEventType(serverEvent, model.models) &&
      declaresEventProperty(serverEvent, serverDiscriminator, model.models);
    return [
      ...(isServerEventTyped
        ? []
        : [
            `its server events are not all objects declaring ${serverDiscriminator}, which the WebSocket classes need`,
          ]),
      ...(query === null || isObjectEventType(query, model.models)
        ? []
        : ['its query is not an object, which the WebSocket classes need']),
    ];
  }

  /**
   * Lists the names the SDK's other types have: every written model's, and every inferred type name
   * of the written methods (their response and params types and page aliases).
   *
   * @param locations - every written resource.
   * @param model - the SDK model.
   * @returns the names, possibly repeated.
   */
  private listOtherTypeNames(locations: readonly IResourceLocation[], model: ISdkModel): string[] {
    const { resourceLayoutService, resourceTypeDeclarationService } = this;
    const methodLists = [
      model.client.methods,
      ...locations.map(({ resource }) => resource.methods),
    ];
    return [
      ...model.models
        .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
        .map(({ name }) => name),
      ...methodLists.flatMap((methods) =>
        resourceTypeDeclarationService.listMethodTypeNames(
          resourceLayoutService.listWrittenMethods(methods),
          model,
        ),
      ),
    ];
  }

  /**
   * Builds one class file: its imports, then the class.
   *
   * @param classFile - the class's file, name and socket opener.
   * @param scope - the resource, its method, the names and the client class.
   * @returns the source file.
   */
  private buildClassFile(
    classFile: IWebSocketClassFile,
    scope: IWebSocketClassScope,
  ): ITypeScriptSourceFile {
    const { path } = classFile;
    const { names } = scope;
    const eventTypeNames = [
      names.clientEventTypeName,
      names.serverEventTypeName,
      ...(names.queryTypeName === null ? [] : [names.queryTypeName]),
    ];
    return {
      path,
      imports: [
        ...classFile.socketImports,
        { ...this.importFrom(path, clientFilePath, [scope.clientClassName]), isTypeOnly: true },
        this.importFrom(path, connectionFilePath, [
          'WebSocketConnection',
          'type WebSocketConnectionOptions',
        ]),
        {
          ...this.importFrom(path, socketTypesFilePath, [
            'WebSocketLike',
            'WebSocketSocketListeners',
          ]),
          isTypeOnly: true,
        },
        { ...this.importFrom(path, scope.location.filePath, eventTypeNames), isTypeOnly: true },
      ],
      declarations: [this.buildClassDeclaration(classFile, scope)],
    };
  }

  /**
   * Declares one WebSocket class: a constructor that connects at once, and the `openSocket`
   * override that opens its kind of socket.
   *
   * @param classFile - the class's name, runtime note and socket opener.
   * @param scope - the method, the names and the client class.
   * @returns the class declaration.
   */
  private buildClassDeclaration(
    classFile: IWebSocketClassFile,
    { method, names, clientClassName }: IWebSocketClassScope,
  ): ITypeScriptDeclaration {
    const queryTypeName = names.queryTypeName ?? defaultQueryTypeName;
    const typeArguments = [
      names.clientEventTypeName,
      names.serverEventTypeName,
      toQuoted(method.serverDiscriminator),
      ...(names.queryTypeName === null ? [] : [names.queryTypeName]),
    ];
    return {
      kind: TypeScriptDeclarationKind.class,
      name: classFile.className,
      isExported: true,
      docComment: [method.description ?? method.summary, classFile.runtimeNote]
        .filter((part) => part !== null)
        .join('\n\n'),
      heritage: `WebSocketConnection<${typeArguments.join(', ')}>`,
      members: [
        {
          docComment: [
            `Connects to \`${method.path}\` at once. Sends made before the socket opens are queued.`,
            '',
            '@param client - the client whose base URL and credentials the handshake uses.',
            '@param options - the handshake query, reconnection and send queue options.',
          ].join('\n'),
          code: [
            `constructor(client: ${clientClassName}, options?: WebSocketConnectionOptions<${queryTypeName}>) {`,
            `  super(client, ${toQuoted(method.path)}, ${toQuoted(method.serverDiscriminator)}, options);`,
            '}',
          ].join('\n'),
        },
        {
          docComment: null,
          code: [
            `protected override openSocket(${classFile.openSocketParameters}): WebSocketLike {`,
            `  ${classFile.openSocketReturn}`,
            '}',
          ].join('\n'),
        },
      ],
      initializer: null,
    };
  }

  /**
   * Imports named bindings of one generated file into another.
   *
   * @param fromPath - the importing file.
   * @param toPath - the imported file.
   * @param namedBindings - the bindings, each optionally `type`-prefixed.
   * @returns the import statement.
   */
  private importFrom(
    fromPath: string,
    toPath: string,
    namedBindings: readonly string[],
  ): ITypeScriptImport {
    return this.sourceFileRendererService.buildNamedImport(
      this.resourceLayoutService.toModuleSpecifier(fromPath, toPath),
      namedBindings,
    );
  }
}

/**
 * Writes a string as a single-quoted TypeScript literal.
 *
 * @param text - a path or a property name from the config or the spec.
 * @returns the literal, with each backslash and single quote escaped.
 */
function toQuoted(text: string): string {
  return `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}
