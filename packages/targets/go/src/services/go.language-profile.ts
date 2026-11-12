import {
  type ICasingModel,
  type IMethodModel,
  type IMethodStreamingModel,
  type IModelDefinition,
  type ISdkModel,
  type IWebhookUnwrapMethodModel,
  defaultInitialisms,
  ResponseKind,
} from '@stainlex/sdk-model';
import {
  ArtefactKind,
  type IArtefactSupport,
  type ILanguageProfile,
  type IWrittenResource,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  requestConfigFieldNames,
  runtimeOptionFunctionNames,
} from '../constants/go-taken-option-names.constant.js';
import {
  goShapeOwner,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import type { GoNamingService } from './go-naming.service.js';

/** A field name a Go composite literal writes unquoted. */
const goIdentifierPattern = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The response kinds read as a stream: server-sent events and JSON Lines. */
const streamedResponseKinds: ReadonlySet<ResponseKind> = new Set([
  ResponseKind.sse,
  ResponseKind.jsonl,
]);

/**
 * The Go target's language profile: every answer is the one the Go skeleton writer gives, so a
 * README or `api.md` line never names a member the SDK lacks.
 *
 * @remarks
 * What the skeleton refuses (pagination, webhooks, WebSockets, streaming, models outside a written
 * top-level resource) it never writes, so the profile lists none of them; a member that names one
 * throws `UnwritableSdkModelException`, which only a missed refusal could reach.
 */
export class GoLanguageProfile implements ILanguageProfile {
  readonly target = goTarget;

  readonly clientMethodsFilePath = 'client.go';

  /**
   * The skeleton is given only the artefacts whose text does not depend on the language, the licence
   * and `.stats.yml`; every other artefact raises its `Unsupported/BehaviourNotWritten` Warning,
   * owned by F23's M5 lane (ruling ON-25).
   */
  readonly artefactSupport: IArtefactSupport = {
    writtenArtefacts: [ArtefactKind.license, ArtefactKind.stats],
    owner: goShapeOwner,
  };

  /**
   * @param goNamingService - names everything as the writer does.
   */
  constructor(private readonly goNamingService: GoNamingService) {}

  /**
   * {@inheritDoc ILanguageProfile.isClientOptionNameFree}
   *
   * @remarks
   * Go: an option is written as `With<Option>` in `option/` and as the field `<Option>` of
   * `RequestConfig`, so its PascalCase name (with the default casing) must not be one of the
   * runtime's own option functions or `RequestConfig` fields. The skeleton writes no scheme helper,
   * so the scheme names take nothing.
   */
  isClientOptionNameFree(optionName: string): boolean {
    const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };
    const fieldName = this.goNamingService.toExportedName(optionName, casing);
    return (
      !requestConfigFieldNames.includes(fieldName) &&
      !runtimeOptionFunctionNames.includes(`With${fieldName}`)
    );
  }

  /** {@inheritDoc ILanguageProfile.toMemberName} */
  toMemberName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toMethodName(name, casing);
  }

  /** {@inheritDoc ILanguageProfile.toArgumentName} */
  toArgumentName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toLocalName(name, casing);
  }

  /** {@inheritDoc ILanguageProfile.toClientOptionName} */
  toClientOptionName(name: string, casing: ICasingModel): string {
    return `With${this.goNamingService.toExportedName(name, casing)}`;
  }

  /** {@inheritDoc ILanguageProfile.toPropertyKey} */
  toPropertyKey(name: string): string {
    return goIdentifierPattern.test(name) ? name : JSON.stringify(name);
  }

  /** {@inheritDoc ILanguageProfile.toTypeName} */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toExportedName(name, casing);
  }

  /** {@inheritDoc ILanguageProfile.toTitleWords} */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.goNamingService.toTitleWords(name, casing);
  }

  /** {@inheritDoc ILanguageProfile.toPageAliasName} */
  toPageAliasName(itemName: string): string {
    throw new UnwritableSdkModelException(goTarget, `a page of ${itemName}`, 'pagination');
  }

  /** {@inheritDoc ILanguageProfile.toWebhookEventTypeName} */
  toWebhookEventTypeName(resourceClassName: string, method: IWebhookUnwrapMethodModel): string {
    throw new UnwritableSdkModelException(
      goTarget,
      `webhook method ${resourceClassName}.${method.name}`,
      'webhook unwrapping',
    );
  }

  /** {@inheritDoc ILanguageProfile.toScalarLiteral} */
  toScalarLiteral(value: string | number | boolean): string {
    return typeof value === 'string' ? JSON.stringify(value) : String(value);
  }

  /** {@inheritDoc ILanguageProfile.findWrittenStreaming} */
  findWrittenStreaming(): IMethodStreamingModel | null {
    return null;
  }

  /** {@inheritDoc ILanguageProfile.listWrittenResources} */
  listWrittenResources(model: ISdkModel): IWrittenResource[] {
    const { casing } = model;
    return listWrittenResources(model.resources).map((resource) => ({
      resource,
      names: [resource.name],
      className: this.goNamingService.toServiceName(resource.name, casing),
      propertyPath: [this.goNamingService.toExportedName(resource.name, casing)],
      filePath: this.goNamingService.toResourceFilePath(resource.name, casing),
    }));
  }

  /** {@inheritDoc ILanguageProfile.listWrittenMethods} */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return listWrittenMethods(methods);
  }

  /** {@inheritDoc ILanguageProfile.listWrittenWebhookMethods} */
  listWrittenWebhookMethods(): IWebhookUnwrapMethodModel[] {
    return [];
  }

  /** {@inheritDoc ILanguageProfile.listWrittenModels} */
  listWrittenModels(resourcePath: readonly string[], model: ISdkModel): IModelDefinition[] {
    return model.models.filter(
      (definition) =>
        !definition.excludedTargets.includes(goTarget) &&
        definition.resourcePath.join('.') === resourcePath.join('.'),
    );
  }

  /** {@inheritDoc ILanguageProfile.listModelOnlyResourcePaths} */
  listModelOnlyResourcePaths(): Array<readonly string[]> {
    return [];
  }

  /** {@inheritDoc ILanguageProfile.toModelOnlyFilePath} */
  toModelOnlyFilePath(resourcePath: readonly string[]): string {
    throw new UnwritableSdkModelException(
      goTarget,
      `the models of ${resourcePath.join('.')}`,
      'models outside a written top-level resource',
    );
  }

  /** {@inheritDoc ILanguageProfile.isStreamedResponseKind} */
  isStreamedResponseKind(responseKind: ResponseKind): boolean {
    return streamedResponseKinds.has(responseKind);
  }

  /** {@inheritDoc ILanguageProfile.findResponseBodyTypeName} */
  findResponseBodyTypeName(): string | null {
    return null;
  }
}
