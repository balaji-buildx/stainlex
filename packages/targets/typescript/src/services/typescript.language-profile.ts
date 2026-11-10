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

  /**
   * {@inheritDoc ILanguageProfile.toMemberName}
   *
   * @remarks
   * TypeScript: a resource property or method, camelCase, e.g. `client.accounts.create`.
   */
  toMemberName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toArgumentName}
   *
   * @remarks
   * TypeScript: a positional argument, camelCase, e.g. `cardId`.
   */
  toArgumentName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toClientOptionName}
   *
   * @remarks
   * TypeScript: a client option, camelCase, e.g. `apiKey`.
   */
  toClientOptionName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(name, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toPropertyKey}
   *
   * @remarks
   * TypeScript: the key as written when it is an identifier, else single-quoted.
   */
  toPropertyKey(name: string): string {
    return this.typeScriptNamingService.toPropertyKey(name);
  }

  /**
   * {@inheritDoc ILanguageProfile.toTypeName}
   *
   * @remarks
   * TypeScript: PascalCase, e.g. `CursorIdPage`.
   */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toPascalCase(name, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toTitleWords}
   *
   * @remarks
   * TypeScript: capitalised words, e.g. `Api Key`.
   */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toTitleWords(name, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toPageAliasName}
   *
   * @remarks
   * TypeScript: `<Item>sPage`, as the model naming service resolves it.
   */
  toPageAliasName(itemModelName: string, casing: ICasingModel): string {
    return this.typeScriptNamingService.toPageAliasName(itemModelName, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toWebhookEventTypeName}
   *
   * @remarks
   * TypeScript: `<Resource><Method>Event`.
   */
  toWebhookEventTypeName(
    resourceClassName: string,
    method: IWebhookUnwrapMethodModel,
    casing: ICasingModel,
  ): string {
    return this.typeScriptNamingService.toWebhookEventTypeName(resourceClassName, method, casing);
  }

  /**
   * {@inheritDoc ILanguageProfile.toScalarLiteral}
   *
   * @remarks
   * TypeScript: a single-quoted string, or a number or boolean as written.
   */
  toScalarLiteral(value: string | number | boolean): string {
    return this.literalTypeService.renderLiteral(value);
  }

  /**
   * {@inheritDoc ILanguageProfile.findWrittenStreaming}
   *
   * @remarks
   * TypeScript: its streaming model unless its `skip` leaves TypeScript out.
   */
  findWrittenStreaming(method: IMethodModel): IMethodStreamingModel | null {
    return findWrittenStreaming(method);
  }

  /**
   * {@inheritDoc ILanguageProfile.listWrittenResources}
   *
   * @remarks
   * TypeScript: the writer's resource locations.
   */
  listWrittenResources(model: ISdkModel): IResourceLocation[] {
    return this.resourceLayoutService.listWrittenResources(model);
  }

  /**
   * {@inheritDoc ILanguageProfile.listWrittenMethods}
   *
   * @remarks
   * TypeScript: those not excluded from TypeScript.
   */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return this.resourceLayoutService.listWrittenMethods(methods);
  }

  /**
   * {@inheritDoc ILanguageProfile.listWrittenWebhookMethods}
   *
   * @remarks
   * TypeScript: those whose `skip` or `only` keeps TypeScript.
   */
  listWrittenWebhookMethods(resource: IResourceModel): IWebhookUnwrapMethodModel[] {
    return listWrittenWebhookMethods(resource);
  }

  /**
   * {@inheritDoc ILanguageProfile.listWrittenModels}
   *
   * @remarks
   * TypeScript: those not excluded from TypeScript.
   */
  listWrittenModels(resourcePath: readonly string[], model: ISdkModel): IModelDefinition[] {
    return this.resourceLayoutService.listWrittenModels(resourcePath, model);
  }

  /**
   * {@inheritDoc ILanguageProfile.listModelOnlyResourcePaths}
   *
   * @remarks
   * TypeScript: `$shared` and any resource excluded from TypeScript whose models are written.
   */
  listModelOnlyResourcePaths(model: ISdkModel): Array<readonly string[]> {
    return this.resourceLayoutService.listModelOnlyResourcePaths(model);
  }

  /**
   * {@inheritDoc ILanguageProfile.toModelOnlyFilePath}
   *
   * @remarks
   * TypeScript: `src/resources/<kebab-names...>.ts`.
   */
  toModelOnlyFilePath(resourcePath: readonly string[]): string {
    return this.resourceLayoutService.toModelOnlyFilePath(resourcePath);
  }

  /**
   * {@inheritDoc ILanguageProfile.isStreamedResponseKind}
   *
   * @remarks
   * TypeScript: server-sent events and JSON Lines.
   */
  isStreamedResponseKind(responseKind: ResponseKind): boolean {
    return streamedResponseKinds.includes(responseKind);
  }

  /**
   * {@inheritDoc ILanguageProfile.findResponseBodyTypeName}
   *
   * @remarks
   * TypeScript: `Response` for a binary or unread stream body, `string` for a text body.
   */
  findResponseBodyTypeName(responseKind: ResponseKind): string | null {
    return typeByResponseKind.get(responseKind) ?? null;
  }

  /**
   * {@inheritDoc ILanguageProfile.hasWrittenVerifiedWebhookMethod}
   *
   * @remarks
   * TypeScript: a written webhook-unwrap method with a key.
   */
  hasWrittenVerifiedWebhookMethod(model: ISdkModel): boolean {
    return hasWrittenVerifiedWebhookMethod(model);
  }

  /**
   * {@inheritDoc ILanguageProfile.hasWrittenWebSocketMethod}
   *
   * @remarks
   * TypeScript: a written WebSocket method.
   */
  hasWrittenWebSocketMethod(model: ISdkModel): boolean {
    return hasWrittenWebSocketMethod(model);
  }

  /**
   * {@inheritDoc ILanguageProfile.buildFileHeaderBlock}
   *
   * @remarks
   * TypeScript: each header line behind the marker, unless already commented.
   */
  buildFileHeaderBlock(fileHeader: string | null, commentMarker: string): string {
    return this.fileHeaderService.buildCommentBlock(fileHeader, commentMarker);
  }
}
