import {
  type IModelDefinition,
  type IResourceModel,
  ModelWireUse,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IOutputFile, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  listResponseProperties,
  listWrittenMethods,
} from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoResourceFileParts } from '../interfaces/i-go-resource-file-parts.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';

/**
 * Writes one resource's file in the v2 shape: its service, its methods, its models and its params
 * types (H:image.go@8dd4897, H:health.go@8dd4897, H:volume.go:151-169@8dd4897).
 *
 * @remarks
 * - The service and its methods are `GoServiceRenderer`'s, the same text on v1 but for the pointer.
 * - Then each declared model in model order: an object model's response struct
 *   (`ResponseStructService`, unless only requests use it) and its params form (unless only
 *   responses do, H:ingress.go:139-170@8dd4897); an enum model (`ResponseStructService`); a union
 *   model, `<Model>Union` (`UnionService`). Then each method's params type. Params forms and
 *   params types are `ParamStructService`'s.
 * - Fields are in `orderGoFields` order. Only what `GoShapeFinderService` lets through reaches here.
 */
export class GoResourceFileService {
  /**
   * @param parts - the naming, type, struct, union, source and service-renderer services.
   */
  constructor(private readonly parts: IGoResourceFileParts) {}

  /**
   * Writes one resource's file.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK.
   * @returns the file, at `<prefix>.go`.
   */
  buildFile(resource: IResourceModel, context: IGoSdkContext): IOutputFile {
    const { paramStructService } = this.parts;
    const models = this.listModels(resource, context);
    const methodParams = listWrittenMethods(resource.methods)
      .map((method) => paramStructService.buildMethodParams(resource, method, context))
      .filter((struct) => struct !== null);
    const paramForms = models
      .filter((definition) => this.isParamForm(definition, context))
      .map((definition) => paramStructService.buildParamForm(definition, context));
    const sections = [
      this.parts.goServiceRenderer.renderService(resource, context),
      ...models.flatMap((definition) => this.renderModel(definition, context)),
      ...methodParams.map((struct) => paramStructService.renderParamsStruct(struct, context)),
    ];
    const imports = this.parts.goSourceService.renderImports([
      ...new Set([
        ...this.listImports(resource, models, context),
        ...[...paramForms, ...methodParams].flatMap((struct) =>
          paramStructService.listImports(struct, context, context.modulePath),
        ),
      ]),
    ]);
    return {
      path: this.parts.goNamingService.toResourceFilePath(resource.name, context.namingContext),
      content: `${context.header}package ${context.packageName}\n\n${imports}${sections.join('\n\n')}\n`,
    };
  }

  /** The models declared in the resource, in model order. */
  private listModels(resource: IResourceModel, context: IGoSdkContext): IModelDefinition[] {
    return context.model.models.filter(
      ({ resourcePath, excludedTargets }) =>
        resourcePath.length === 1 &&
        resourcePath[0] === resource.name &&
        !excludedTargets.includes(goTarget),
    );
  }

  /** One declared model's sections, by what it is written as. */
  private renderModel(definition: IModelDefinition, context: IGoSdkContext): string[] {
    const { responseStructService, responseTypeService, unionService } = this.parts;
    const kind = responseTypeService.toModelKind(definition, context);
    const type = definition.nonObjectType;
    if (kind === GoModelKind.enum) {
      return [responseStructService.renderEnumModel(definition, context)];
    }
    if (kind === GoModelKind.openEnum) {
      return [responseStructService.renderOpenEnumModel(definition, context)];
    }
    if (kind === GoModelKind.union && type?.kind === TypeReferenceKind.union) {
      return [unionService.renderUnion(`${definition.name}Union`, type, context)];
    }
    if (kind !== GoModelKind.object) {
      throw new UnwritableSdkModelException(goTarget, `model ${definition.name}`, 'its type');
    }
    return this.renderObjectModel(definition, context);
  }

  /** An object model's response struct and params form, by the sides that use it. */
  private renderObjectModel(definition: IModelDefinition, context: IGoSdkContext): string[] {
    return [
      ...(this.isResponseStruct(definition, context)
        ? [this.parts.responseStructService.renderModel(definition, context)]
        : []),
      ...(this.isParamForm(definition, context)
        ? [
            this.parts.paramStructService.renderParamsStruct(
              this.parts.paramStructService.buildParamForm(definition, context),
              context,
            ),
          ]
        : []),
    ];
  }

  /** Whether a model is written as a response struct: an object model responses use. */
  private isResponseStruct(definition: IModelDefinition, context: IGoSdkContext): boolean {
    return (
      definition.wireUse !== ModelWireUse.request &&
      this.parts.responseTypeService.toModelKind(definition, context) === GoModelKind.object
    );
  }

  /** Whether a model is written as a params form: an object model requests use. */
  private isParamForm(definition: IModelDefinition, context: IGoSdkContext): boolean {
    return (
      definition.wireUse !== ModelWireUse.response &&
      this.parts.responseTypeService.toModelKind(definition, context) === GoModelKind.object
    );
  }

  /** The packages the file uses: its service section's, then its response types'. */
  private listImports(
    resource: IResourceModel,
    models: readonly IModelDefinition[],
    context: IGoSdkContext,
  ): string[] {
    const { modulePath } = context;
    const typeImports = new Set([
      ...models.flatMap((definition) => this.listModelImports(definition, context)),
      ...(models.some((definition) =>
        this.parts.responseStructService.usesConstantPackage(definition, context),
      )
        ? [`${modulePath}/shared/constant`]
        : []),
    ]);
    return [...this.parts.goServiceRenderer.listImports(resource, context), ...typeImports];
  }

  /**
   * The packages one model's response declarations use: `encoding/json` for `ToParam` and a
   * union's `As` methods, `apijson` for decoding, `respjson` for the metadata. A params form's are
   * `ParamStructService`'s.
   */
  private listModelImports(definition: IModelDefinition, context: IGoSdkContext): string[] {
    const apijson = `${context.modulePath}/internal/apijson`;
    const respjson = `${context.modulePath}/packages/respjson`;
    const kind = this.parts.responseTypeService.toModelKind(definition, context);
    if (kind === GoModelKind.union) {
      return ['encoding/json', apijson, respjson];
    }
    if (kind !== GoModelKind.object) {
      return [];
    }
    const hasInlineUnion = listResponseProperties(definition.properties).some(
      ({ type }) => type.kind === TypeReferenceKind.union,
    );
    const structImports = this.isResponseStruct(definition, context)
      ? [...(hasInlineUnion ? ['encoding/json'] : []), apijson, respjson]
      : [];
    return [
      ...(definition.wireUse === ModelWireUse.both ? ['encoding/json'] : []),
      ...structImports,
    ];
  }
}
