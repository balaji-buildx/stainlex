import type {
  ICasingModel,
  IMethodModel,
  IMethodStreamingModel,
  IModelDefinition,
  IResourceModel,
  ISdkModel,
  IWebhookUnwrapMethodModel,
  ResponseKind,
} from '@stainlex/sdk-model';
import type { ILanguageProfile } from '@stainlex/writer-kit';

import { topLevelFilePath } from '../constants/resource-file-paths.constant.js';
import { findWrittenStreaming } from '../constants/streaming-method.constant.js';
import { typeScriptCommentMarker } from '../constants/typescript-comment-marker.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { hasWrittenWebSocketMethod } from '../constants/web-socket-method.constant.js';
import {
  hasWrittenVerifiedWebhookMethod,
  listWrittenWebhookMethods,
} from '../constants/webhook-method.constant.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { FileHeaderService } from './file-header.service.js';
import type { LiteralTypeService } from './literal-type.service.js';
import { streamedResponseKinds } from './method-type-declaration.service.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import { typeByResponseKind } from './resource-method.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * The TypeScript target's language profile: every answer delegates to the service or rule the
 * TypeScript writer itself uses, so the README, `api.md` and the package files name, place and
 * comment exactly what the writer writes.
 *
 * @remarks
 * Built from the writer's own service instances (`createTypescriptModule`), never second copies, so
 * the layout it reports is the one the writer wrote.
 */
export class TypeScriptLanguageProfile implements ILanguageProfile {
  readonly target = typescriptTarget;

  readonly sourceCommentMarker = typeScriptCommentMarker;

  readonly clientMethodsFilePath = topLevelFilePath;

  /**
   * @param typeScriptNamingService - cases every name the way the writer does.
   * @param resourceLayoutService - says which resources, methods and models are written, and where.
   * @param literalTypeService - writes literals escaped as the writer's own are.
   * @param fileHeaderService - renders `settings.file_header` as a comment block.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly literalTypeService: LiteralTypeService,
    private readonly fileHeaderService: FileHeaderService,
  ) {}

  /** A resource property or method, camelCase, e.g. `client.accounts.create`. */
  toMemberName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /** A positional argument, camelCase, e.g. `cardId`. */
  toArgumentName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /** A client option, camelCase, e.g. `apiKey`. */
  toClientOptionName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /** The key as written when it is an identifier, else single-quoted. */
  toPropertyKey(name: string): string {
    return this.typeScriptNamingService.toPropertyKey(name);
  }

  /** PascalCase, e.g. `CursorIdPage`. */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toPascalCase(name, casing);
  }

  /** Capitalised words, e.g. `Api Key`. */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toTitleWords(name, casing);
  }

  /** `<Item>sPage`, as the model naming service resolves it. */
  toPageAliasName(itemModelName: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toPageAliasName(itemModelName, casing);
  }

  /** `<Resource><Method>Event`. */
  toWebhookEventTypeName(
    resourceClassName: string,
    method: IWebhookUnwrapMethodModel,
    casing: ICasingModel,
  ): string {
    return this.typeScriptNamingService.toWebhookEventTypeName(resourceClassName, method, casing);
  }

  /** A single-quoted string, or a number or boolean as written. */
  toLiteral(value: string | number | boolean): string {
    return this.literalTypeService.renderLiteral(value);
  }

  /** Its streaming model unless its `skip` leaves TypeScript out. */
  findWrittenStreaming(method: IMethodModel): IMethodStreamingModel | null {
    return findWrittenStreaming(method);
  }

  /** The writer's resource locations. */
  listWrittenResources(model: ISdkModel): IResourceLocation[] {
    return this.resourceLayoutService.listWrittenResources(model);
  }

  /** Those not excluded from TypeScript. */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return this.resourceLayoutService.listWrittenMethods(methods);
  }

  /** Those whose `skip` or `only` keeps TypeScript. */
  listWrittenWebhookMethods(resource: IResourceModel): IWebhookUnwrapMethodModel[] {
    return listWrittenWebhookMethods(resource);
  }

  /** Those not excluded from TypeScript. */
  listWrittenModels(resourcePath: readonly string[], model: ISdkModel): IModelDefinition[] {
    return this.resourceLayoutService.listWrittenModels(resourcePath, model);
  }

  /** `$shared` and any resource excluded from TypeScript whose models are written. */
  listModelOnlyResourcePaths(model: ISdkModel): Array<readonly string[]> {
    return this.resourceLayoutService.listModelOnlyResourcePaths(model);
  }

  /** `src/resources/<kebab-names...>.ts`. */
  toModelOnlyFilePath(resourcePath: readonly string[]): string {
    return this.resourceLayoutService.toModelOnlyFilePath(resourcePath);
  }

  /** Server-sent events and JSON Lines. */
  isStreamedResponseKind(responseKind: ResponseKind): boolean {
    return streamedResponseKinds.includes(responseKind);
  }

  /** `Response` for a binary or unread stream body, `string` for a text body. */
  findResponseBodyTypeName(responseKind: ResponseKind): string | null {
    return typeByResponseKind.get(responseKind) ?? null;
  }

  /** A written webhook-unwrap method with a key. */
  hasWrittenVerifiedWebhookMethod(model: ISdkModel): boolean {
    return hasWrittenVerifiedWebhookMethod(model);
  }

  /** A written WebSocket method. */
  hasWrittenWebSocketMethod(model: ISdkModel): boolean {
    return hasWrittenWebSocketMethod(model);
  }

  /** Each header line behind the marker, unless already commented. */
  buildFileHeaderBlock(fileHeader: string | null, commentMarker: string): string {
    return this.fileHeaderService.buildCommentBlock(fileHeader, commentMarker);
  }
}
