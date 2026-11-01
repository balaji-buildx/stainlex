import { posix } from 'node:path';

import type {
  IMethodModel,
  IModelDefinition,
  IResourceModel,
  ISdkModel,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import {
  resourceIndexFilePath,
  topLevelFilePath,
  topLevelTestFilePath,
} from '../constants/resource-file-paths.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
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
 * - A `custom: true` resource is refused until custom-code preservation ships (F37, phase 2), because
 *   writing it would replace the code it hands the resource to.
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
   * @throws UnwritableSdkModelException for a written `custom: true` resource, or two resources
   *   (or a resource and the client's or index files) that would write one path.
   */
  listWrittenResources(model: ISdkModel): IResourceLocation[] {
    const locations = this.listLocations(model.resources, [], model);
    const claims: IFilePathClaim[] = [];
    for (const claim of this.listPathClaims(locations, model)) {
      const owner = this.findPathOwner(claim.path, claims);
      if (owner !== null) {
        throw new UnwritableSdkModelException(
          typescriptTarget,
          claim.owner,
          `its file ${claim.path} would replace that of ${owner}`,
        );
      }
      claims.push(claim);
    }
    return locations;
  }

  /**
   * Lists every path the SDK writes for its resources: the resource index, the client methods'
   * types and tests when there are written client methods, and each resource's file, test file and,
   * with sub-resources, its directory's index and the re-export beside it.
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
          { path: location.testFilePath, owner },
          ...(location.hasSubresources
            ? [
                { path: `${directory}/index.ts`, owner: `the index of ${owner}` },
                { path: `${directory}.ts`, owner: `the re-export of ${owner}` },
              ]
            : []),
        ];
      }),
    ];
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
   * Lists the models a resource name declares that the SDK writes, in the SDK model's order.
   *
   * @param resourceName - the declaring resource's snake_case name, as `IModelDefinition` gives it.
   * @param model - the SDK model.
   * @returns the models not excluded from TypeScript.
   */
  listWrittenModels(resourceName: string, model: ISdkModel): IModelDefinition[] {
    return model.models.filter(
      (definition) => definition.resourceName === resourceName && this.isWritten(definition),
    );
  }

  /**
   * Lists the resource names that declare written models but are not written resources, such as
   * `$shared`, or a resource excluded from TypeScript whose models others use.
   *
   * @param model - the SDK model.
   * @returns the names, in the order their first model comes.
   */
  listModelOnlyResourceNames(model: ISdkModel): string[] {
    const resourceNames = model.resources
      .filter((resource) => this.isWritten(resource))
      .map(({ name }) => name);
    const modelResourceNames = model.models
      .filter((definition) => this.isWritten(definition))
      .map(({ resourceName }) => resourceName)
      .filter((resourceName) => !resourceNames.includes(resourceName));
    return [...new Set(modelResourceNames)];
  }

  /**
   * Finds the file that declares a resource name's models: the written top-level resource's file,
   * else that name's models-only file.
   *
   * @param resourceName - the declaring resource's snake_case name.
   * @param model - the SDK model.
   * @returns the file's path.
   */
  resolveModelFilePath(resourceName: string, model: ISdkModel): string {
    const resource = model.resources.find(
      (candidate) => candidate.name === resourceName && this.isWritten(candidate),
    );
    return resource === undefined
      ? this.toTopLevelFilePath(resourceName)
      : this.toLocation(resource, [], model).filePath;
  }

  /**
   * The path of a file named after a top-level name, `src/resources/<kebab-name>.ts`: a resource's
   * file, the re-export of a resource with sub-resources, or a models-only file.
   *
   * @param name - the snake_case name.
   * @returns the path.
   */
  toTopLevelFilePath(name: string): string {
    return `src/resources/${this.typeScriptNamingService.toFileName(name)}.ts`;
  }

  /**
   * Writes the module specifier that imports one generated file from another.
   *
   * @param fromPath - the importing file, for example `src/resources/accounts/cards.ts`.
   * @param toPath - the imported file, for example `src/core/resource.ts`.
   * @returns the relative, extensionless specifier, for example `../../core/resource`.
   */
  toModuleSpecifier(fromPath: string, toPath: string): string {
    const relative = posix.relative(posix.dirname(fromPath), toPath.replace(/\.ts$/, ''));
    return relative.startsWith('.') ? relative : `./${relative}`;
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
        if (resource.isCustom) {
          throw new UnwritableSdkModelException(
            typescriptTarget,
            `resource ${location.names.join('.')}`,
            'custom: true hands it to custom code, which is preserved from F37 (phase 2)',
          );
        }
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
      testFilePath: `tests/api-resources/${fileSegments.join('/')}.test.ts`,
      hasSubresources,
    };
  }
}
