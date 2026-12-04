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
  type IRenderedArgument,
  type IWrittenResource,
  type ReadmeSectionKind,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import { isGoOptionNameTaken } from '../constants/go-taken-option-names.constant.js';
import {
  goShapeOwner,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { SurfaceSelectionService } from './surface-selection.service.js';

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
 * What the skeleton refuses (pagination, webhooks, WebSockets, v1 streaming, models outside a written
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

  /** {@inheritDoc ILanguageProfile.codeFenceLanguage} */
  readonly codeFenceLanguage = 'go';

  /** {@inheritDoc ILanguageProfile.hasApiMdTitle} */
  readonly hasApiMdTitle = true;

  /** {@inheritDoc ILanguageProfile.listsModelOnlyGroupsInResourceOrder} Go lists no models-only group. */
  readonly listsModelOnlyGroupsInResourceOrder = false;

  /** {@inheritDoc ILanguageProfile.nullLiteral} Go has none: the surface picks `param.Null` or a zero value. */
  readonly nullLiteral = 'nil';

  /** None: the README is not written for Go yet (`artefactSupport`), so no section is planned. */
  readonly readmeSectionPlan: readonly ReadmeSectionKind[] = [];

  /**
   * @param goNamingService - names everything as the writer does.
   * @param surfaceSelectionService - selects the surface names are written for, as the writer does.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly surfaceSelectionService: SurfaceSelectionService,
  ) {}

  /**
   * Resolves the naming context of a profile call that is given only a casing, not the model: the
   * casing and the surface a Go target with no surface option selects, v1. The README and `api.md`
   * names that reach it are not written for Go yet (`artefactSupport`), and `init`, its other caller,
   * names a new SDK, which has no `enable_v2`. A call with the model resolves its own surface
   * (`listWrittenResources`).
   */
  private toNamingContext(casing: ICasingModel): IGoNamingContext {
    return { casing, surface: this.surfaceSelectionService.selectSurface(null) };
  }

  /**
   * {@inheritDoc ILanguageProfile.isClientOptionNameFree}
   *
   * @remarks
   * Go: an option is written as `With<Option>` in `option/` and as the field `<Option>` of
   * `RequestConfig`, so its PascalCase name (with the default casing) must not be one of the
   * runtime's own option functions or `RequestConfig` members (`isGoOptionNameTaken`). The skeleton writes no scheme helper,
   * so the scheme names take nothing.
   */
  isClientOptionNameFree(optionName: string): boolean {
    const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };
    const fieldName = this.goNamingService.toExportedName(optionName, this.toNamingContext(casing));
    return !isGoOptionNameTaken(fieldName);
  }

  /** {@inheritDoc ILanguageProfile.toMemberName} */
  toMemberName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toMethodName(name, this.toNamingContext(casing));
  }

  /** {@inheritDoc ILanguageProfile.toArgumentName} */
  toArgumentName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toLocalName(name, this.toNamingContext(casing));
  }

  /** {@inheritDoc ILanguageProfile.toClientOptionName} */
  toClientOptionName(name: string, casing: ICasingModel): string {
    return `With${this.goNamingService.toExportedName(name, this.toNamingContext(casing))}`;
  }

  /** {@inheritDoc ILanguageProfile.toPropertyKey} */
  toPropertyKey(name: string): string {
    return goIdentifierPattern.test(name) ? name : JSON.stringify(name);
  }

  /** {@inheritDoc ILanguageProfile.toTypeName} */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.goNamingService.toExportedName(name, this.toNamingContext(casing));
  }

  /** {@inheritDoc ILanguageProfile.toTitleWords} */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.goNamingService.toTitleWords(name, this.toNamingContext(casing));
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

  /**
   * {@inheritDoc ILanguageProfile.findWrittenStreaming}
   *
   * @remarks
   * Go: the method's stream, which the writer writes on v2 (task 456); a stream it refuses, on v1
   * or by shape, keeps the SDK from being written at all.
   */
  findWrittenStreaming(method: IMethodModel): IMethodStreamingModel | null {
    return method.streaming;
  }

  /** {@inheritDoc ILanguageProfile.listWrittenResources} */
  listWrittenResources(model: ISdkModel): IWrittenResource[] {
    const namingContext = this.surfaceSelectionService.resolveNamingContext(model);
    return listWrittenResources(model.resources).map((resource) => ({
      resource,
      names: resource.resourcePath,
      className: this.goNamingService.toServiceName(resource.resourcePath, namingContext),
      propertyPath: resource.resourcePath.map((name) =>
        this.goNamingService.toExportedName(name, namingContext),
      ),
      filePath: this.goNamingService.toResourceFilePath(resource.resourcePath, namingContext),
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

  /**
   * {@inheritDoc ILanguageProfile.applyNamingOverrides}
   *
   * @remarks
   * Go: none; the Go writer refuses a naming override on a model instead of honouring it.
   */
  applyNamingOverrides(model: ISdkModel): ISdkModel {
    return model;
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

  /**
   * {@inheritDoc ILanguageProfile.renderClientConstruction}
   *
   * @remarks
   * Refused: the Go form needs the module's import alias and the surface's option constructors, which
   * the port does not give, and no README is written for Go yet.
   */
  renderClientConstruction(variableName: string, clientClassName: string): string {
    throw this.refuseRendering(`the construction of ${variableName} (${clientClassName})`);
  }

  /** {@inheritDoc ILanguageProfile.renderEnvironmentRead} Refused: no README is written for Go yet. */
  renderEnvironmentRead(variable: string): string {
    throw this.refuseRendering(`the read of ${variable}`);
  }

  /**
   * {@inheritDoc ILanguageProfile.renderParamsObject}
   *
   * @remarks
   * Refused: the surface picks the form, `F(...)` fields (v1) or struct literals (v2), and no README
   * is written for Go yet.
   */
  renderParamsObject(params: readonly IRenderedArgument[]): string {
    throw this.refuseRendering(`${params.length} params`);
  }

  /** {@inheritDoc ILanguageProfile.renderArrayLiteral} Refused: the element type picks the Go form. */
  renderArrayLiteral(itemSources: readonly string[]): string {
    throw this.refuseRendering(`an array of ${itemSources.length} items`);
  }

  /** {@inheritDoc ILanguageProfile.renderObjectLiteral} Refused: the surface picks the Go form. */
  renderObjectLiteral(fields: readonly IRenderedArgument[]): string {
    throw this.refuseRendering(`an object of ${fields.length} fields`);
  }

  /** {@inheritDoc ILanguageProfile.renderIteration} Refused: no README is written for Go yet. */
  renderIteration(itemName: string): string {
    throw this.refuseRendering(`the loop over ${itemName}`);
  }

  /**
   * {@inheritDoc ILanguageProfile.renderAsyncIteration}
   *
   * @remarks
   * Refused: Go has no async loop; its auto-paging reads `iter.Next()`, and no README is written for
   * Go yet.
   */
  renderAsyncIteration(itemName: string): string {
    throw this.refuseRendering(`the async loop over ${itemName}`);
  }

  /** {@inheritDoc ILanguageProfile.renderApiMdTypes} Refused: no `api.md` is written for Go yet. */
  renderApiMdTypes(filePath: string): string[] {
    throw this.refuseRendering(`the types of ${filePath}`);
  }

  /** {@inheritDoc ILanguageProfile.renderApiMdMethodLine} Refused: no `api.md` is written for Go yet. */
  renderApiMdMethodLine(method: IMethodModel): string {
    throw this.refuseRendering(`method ${method.name}`);
  }

  /**
   * Builds the guard a rendering member throws: `artefactSupport` keeps the README and `api.md` from
   * being built for Go, so only a missed gate reaches one.
   *
   * @param subject - what could not be rendered.
   * @returns the exception to throw.
   */
  private refuseRendering(subject: string): UnwritableSdkModelException {
    return new UnwritableSdkModelException(goTarget, subject, 'the README and api.md');
  }
}
