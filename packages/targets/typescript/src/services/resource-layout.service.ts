import { posix } from 'node:path';

import type {
  IMethodModel,
  IModelDefinition,
  IResourceModel,
  ISdkModel,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import {
  browserWebSocketFileName,
  nodeWebSocketFileName,
  resourceIndexFilePath,
  topLevelFilePath,
  topLevelTestFilePath,
} from '../constants/resource-file-paths.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import {
  findWrittenWebSocketMethod,
  isBrowserWebSocketWritten,
} from '../constants/web-socket-method.constant.js';
import type { IFilePathClaim } from '../interfaces/i-file-path-claim.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Decides which resources, methods and models the TypeScript SDK writes, where each one's file goes
 * and how the client reaches each resource, in the layout of a Stainless SDK (`@anthropic-ai/sdk` 0.85.0 `src/resources/messages/`).
 *
 * @remarks
 * - A resource, method or model whose `excludedTargets` names `typescript` is not written; an
 *   excluded resource takes its methods and sub-resources with it.
 * - A resource without written sub-resources is `src/resources/<parents…>/<name>.ts`. One with them
 *   moves into a directory of its own name, `<parents…>/<name>/<name>.ts`, beside the sub-resources'
 *   files, so a top-level `cards` and `accounts.cards` never share a file.
 * - A resource gets a test file only when it has a written method, so no test file is empty (P6).
 * - `listLayoutShapes` lists a `custom: true` resource, which is not written until custom-code
 *   preservation ships (F37, phase 2) because writing it would replace the code it hands the
 *   resource to, and any two things that would write one path.
 */
export class ResourceLayoutService {
  /**
   * @param typeScriptNamingService - names each resource's file, class and client property.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Lists every resource the SDK writes, with where its files go.
   *
   * @param model - the SDK model.
   * @returns the written resources, depth first, each before its sub-resources, in config order.
   *   One that cannot be laid out is listed by `listLayoutShapes`.
   */
  listWrittenResources(model: ISdkModel): IResourceLocation[] {
    return this.listLocations(model.resources, [], model);
  }

  /**
   * Lists what the layout cannot write: a written `custom: true` resource, a written resource's
   * `webhook_unwrap` methods (F17, until task 80 writes them), and anything that would
   * write a path something before it already writes, such as a resource named `index`, a
   * sub-resource named like its parent, or a resource named like `$shared`'s models-only file.
   *
   * @param locations - every written resource, as `listWrittenResources` lists them.
   * @param model - the SDK model.
   * @returns the shapes, the custom resources first, then the webhook-unwrap methods, then the
   *   collisions in claim order.
   */
  listLayoutShapes(locations: readonly IResourceLocation[], model: ISdkModel): IUnwritableShape[] {
    const customShapes = locations
      .filter(({ resource }) => resource.isCustom)
      .map(({ names }) =>
        toUnwritableShape(
          UnwritableShapeKind.customResource,
          null,
          `resource ${names.join('.')}: custom: true hands it to custom code`,
          ['resources', names.join('.subresources.'), 'custom'].join('.'),
        ),
      );
    const webhookShapes = locations.flatMap(({ names, resource }) =>
      resource.webhookUnwrapMethods
        .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
        .map(({ name, configKeyPath }) =>
          toUnwritableShape(
            UnwritableShapeKind.webhookUnwrapMethod,
            null,
            `method ${[...names, name].join('.')}: a webhook_unwrap method is not written yet`,
            configKeyPath,
          ),
        ),
    );
    const claims: IFilePathClaim[] = [];
    const collisionShapes = [
      ...this.listPathClaims(locations, model),
      ...this.listModelOnlyResourcePaths(model).map((resourcePath) => ({
        path: this.toModelOnlyFilePath(resourcePath),
        owner: `the models of ${resourcePath.join('.')}`,
      })),
    ].flatMap((claim) => {
      const owner = this.findPathOwner(claim.path, claims);
      claims.push(claim);
      return owner === null
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.filePathCollision,
              null,
              `${claim.owner}: its file ${claim.path} would replace that of ${owner}`,
            ),
          ];
    });
    return [...customShapes, ...webhookShapes, ...collisionShapes];
  }

  /**
   * Lists every path the SDK writes for its resources: the resource index, the client methods'
   * types and tests when there are written client methods, and each resource's file, test file,
   * with sub-resources its directory's index and the re-export beside it, and with a written
   * websocket method its WebSocket class files.
   *
   * @param locations - every written resource.
   * @param model - the SDK model.
   * @returns the claims, in that order.
   */
  listPathClaims(locations: readonly IResourceLocation[], model: ISdkModel): IFilePathClaim[] {
    const clientClaims =
      this.listWrittenMethods(model.client.methods).length === 0
        ? []
        : [
            { path: topLevelFilePath, owner: "the client methods' types" },
            { path: topLevelTestFilePath, owner: "the client methods' tests" },
          ];
    return [
      { path: resourceIndexFilePath, owner: 'the resource index' },
      ...clientClaims,
      ...locations.flatMap((location) => {
        const owner = `resource ${location.names.join('.')}`;
        const directory = posix.dirname(location.filePath);
        return [
          { path: location.filePath, owner },
          ...(location.testFilePath === null ? [] : [{ path: location.testFilePath, owner }]),
          ...(location.hasSubresources
            ? [
                { path: `${directory}/index.ts`, owner: `the index of ${owner}` },
                { path: `${directory}.ts`, owner: `the re-export of ${owner}` },
              ]
            : []),
          ...this.listWebSocketClaims(location, model, owner),
        ];
      }),
    ];
  }

  /**
   * Lists the WebSocket class files of a resource with a written websocket method: `ws.ts`, then
   * `websocket.ts` when the browser class is written (F14 contract 4).
   *
   * @param location - the resource.
   * @param model - the SDK model, whose client says whether the browser class is written.
   * @param owner - the resource, as the claims name their owner.
   * @returns the claims; none for a resource without a written websocket method.
   */
  private listWebSocketClaims(
    location: IResourceLocation,
    model: ISdkModel,
    owner: string,
  ): IFilePathClaim[] {
    if (findWrittenWebSocketMethod(location.resource) === null) {
      return [];
    }
    return [
      {
        path: this.toWebSocketFilePath(location, nodeWebSocketFileName),
        owner: `the Node WebSocket class of ${owner}`,
      },
      ...(isBrowserWebSocketWritten(model.client)
        ? [
            {
              path: this.toWebSocketFilePath(location, browserWebSocketFileName),
              owner: `the browser WebSocket class of ${owner}`,
            },
          ]
        : []),
    ];
  }

  /**
   * The path of one of a resource's WebSocket class files, in the directory of the resource's name:
   * the one its sub-resources share, or, for a resource without them, one beside its file
   * (`src/resources/realtime.ts` and `src/resources/realtime/ws.ts`).
   *
   * @param location - the resource.
   * @param fileName - `ws.ts` or `websocket.ts`.
   * @returns the path, for example `src/resources/realtime/ws.ts`.
   */
  toWebSocketFilePath(location: IResourceLocation, fileName: string): string {
    const directory = location.hasSubresources
      ? posix.dirname(location.filePath)
      : location.filePath.replace(/\.ts$/, '');
    return `${directory}/${fileName}`;
  }

  /**
   * Finds what already writes a path.
   *
   * @param path - the path.
   * @param claims - the paths claimed so far.
   * @returns the owner, or `null` when the path is free.
   */
  findPathOwner(path: string, claims: readonly IFilePathClaim[]): string | null {
    return claims.find((claim) => claim.path === path)?.owner ?? null;
  }

  /**
   * Lists the written sub-resources of one written resource.
   *
   * @param location - the resource.
   * @param locations - every written resource, as `listWrittenResources` lists them.
   * @returns its direct sub-resources, in config order.
   */
  listChildren(
    location: IResourceLocation,
    locations: readonly IResourceLocation[],
  ): IResourceLocation[] {
    return locations.filter(
      ({ names }) =>
        names.length === location.names.length + 1 &&
        location.names.every((name, index) => names[index] === name),
    );
  }

  /**
   * Lists the methods the SDK writes.
   *
   * @param methods - a resource's or the client's methods.
   * @returns those not excluded from TypeScript, in order.
   */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return methods.filter((method) => this.isWritten(method));
  }

  /**
   * Lists the models a resource declares that the SDK writes, in the SDK model's order.
   *
   * @param resourcePath - the declaring resource's snake_case names from the top, as
   *   `IModelDefinition.resourcePath` gives them.
   * @param model - the SDK model.
   * @returns the models not excluded from TypeScript.
   */
  listWrittenModels(resourcePath: readonly string[], model: ISdkModel): IModelDefinition[] {
    return model.models.filter(
      (definition) =>
        this.isSamePath(definition.resourcePath, resourcePath) && this.isWritten(definition),
    );
  }

  /**
   * Lists the resources that declare written models but are not written resources, such as
   * `$shared`, or a resource excluded from TypeScript whose models others use.
   *
   * @param model - the SDK model.
   * @returns the resource paths, in the order their first model comes.
   */
  listModelOnlyResourcePaths(model: ISdkModel): Array<readonly string[]> {
    const modelOnlyPaths = new Map<string, readonly string[]>();
    for (const definition of model.models) {
      const { resourcePath } = definition;
      if (this.isWritten(definition) && this.findWrittenLocation(resourcePath, model) === null) {
        modelOnlyPaths.set(resourcePath.join('.'), resourcePath);
      }
    }
    return [...modelOnlyPaths.values()];
  }

  /**
   * Finds the file that declares a resource's models: the written resource's file, else that
   * resource's models-only file.
   *
   * @param resourcePath - the declaring resource's snake_case names from the top.
   * @param model - the SDK model.
   * @returns the file's path.
   */
  resolveModelFilePath(resourcePath: readonly string[], model: ISdkModel): string {
    return (
      this.findWrittenLocation(resourcePath, model)?.filePath ??
      this.toModelOnlyFilePath(resourcePath)
    );
  }

  /**
   * The path of a models-only file, `src/resources/<kebab-names...>.ts`.
   *
   * @param resourcePath - the declaring resource's snake_case names from the top.
   * @returns the path.
   */
  toModelOnlyFilePath(resourcePath: readonly string[]): string {
    const segments = resourcePath.map((name) => this.typeScriptNamingService.toFileName(name));
    return `src/resources/${segments.join('/')}.ts`;
  }

  /**
   * Writes the module specifier that imports one generated file from another.
   *
   * @param fromPath - the importing file, for example `src/resources/accounts/cards.ts`.
   * @param toPath - the imported file, for example `src/core/resource.ts`.
   * @returns the relative, extensionless specifier, for example `../../core/resource`.
   */
  toModuleSpecifier(fromPath: string, toPath: string): string {
    const target = toPath.replace(/\.ts$/, '');
    // Relative to the target's directory, then its name: a file beside a directory of its own name
    // (`shelves.ts` and `shelves/bins.ts`) would otherwise give the empty path `./`.
    const relative = posix.join(
      posix.relative(posix.dirname(fromPath), posix.dirname(target)),
      posix.basename(target),
    );
    return relative.startsWith('.') ? relative : `./${relative}`;
  }

  /** Whether two resource paths name the same resource. */
  private isSamePath(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((name, index) => name === second[index]);
  }

  /**
   * Walks down the written resources along a path.
   *
   * @returns the written resource's location, or `null` when the path names no written resource
   *   (`$shared`, or a resource TypeScript excludes, which takes its sub-resources with it).
   */
  private findWrittenLocation(
    resourcePath: readonly string[],
    model: ISdkModel,
  ): IResourceLocation | null {
    let resources = model.resources;
    let location: IResourceLocation | null = null;
    for (const name of resourcePath) {
      const resource = resources.find(
        (candidate) => candidate.name === name && this.isWritten(candidate),
      );
      if (resource === undefined) {
        return null;
      }
      location = this.toLocation(resource, location?.names ?? [], model);
      resources = resource.subresources;
    }
    return location;
  }

  /** Whether the SDK writes something: its `excludedTargets` does not name `typescript`. */
  private isWritten(subject: IResourceModel | IMethodModel | IModelDefinition): boolean {
    return !subject.excludedTargets.includes(typescriptTarget);
  }

  /** Lists the written resources among siblings, and theirs, depth first. */
  private listLocations(
    resources: readonly IResourceModel[],
    parentNames: readonly string[],
    model: ISdkModel,
  ): IResourceLocation[] {
    return resources
      .filter((resource) => this.isWritten(resource))
      .flatMap((resource) => {
        const location = this.toLocation(resource, parentNames, model);
        return [location, ...this.listLocations(resource.subresources, location.names, model)];
      });
  }

  /** Places one resource's files. */
  private toLocation(
    resource: IResourceModel,
    parentNames: readonly string[],
    model: ISdkModel,
  ): IResourceLocation {
    const { typeScriptNamingService } = this;
    const names = [...parentNames, resource.name];
    const segments = names.map((name) => typeScriptNamingService.toFileName(name));
    const hasSubresources = resource.subresources.some((subresource) =>
      this.isWritten(subresource),
    );
    const fileSegments = hasSubresources ? [...segments, segments.at(-1) ?? ''] : segments;
    return {
      resource,
      names,
      className: typeScriptNamingService.toPascalCase(resource.name, model.casing),
      propertyPath: names.map((name) => typeScriptNamingService.toCamelCase(name, model.casing)),
      filePath: `src/resources/${fileSegments.join('/')}.ts`,
      testFilePath:
        this.listWrittenMethods(resource.methods).length === 0
          ? null
          : `tests/api-resources/${fileSegments.join('/')}.test.ts`,
      hasSubresources,
    };
  }
}
