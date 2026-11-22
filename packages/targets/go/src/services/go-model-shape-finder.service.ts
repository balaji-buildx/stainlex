import {
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  ModelWireUse,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  DiagnosticSeverity,
  type ITargetInspection,
  type IUnwritableShape,
} from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  goPhase3Owner,
  listWrittenMethods,
  listWrittenResources,
  toGoNotYetWrittenShape,
} from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoModelShapeFinderParts } from '../interfaces/i-go-model-shape-finder-parts.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoUnhonouredExtensionUse } from '../interfaces/i-go-unhonoured-extension-use.js';

/** The code an extension the Go writer does not honour yet raises (F2, P1). */
const notYetHonouredCode = 'Config/NotYetHonoured';

/** The extension that makes an enum or a constant a distinct type (F8, F23). */
const nominalExtension = 'x-stainless-nominal';

/** The extension that keeps a model's earlier Go name once it appears in responses (F8, F23). */
const renameResponseModelExtension = 'x-stainless-go-rename-response-model';

/**
 * Finds what the Go writer cannot write of the SDK model's declared models and types, for
 * `GoUnwritableShapeFinder` (M5b task 460, split from it as Python's `PythonModelShapeFinder` is).
 *
 * @remarks
 * - A model's shapes are its placement (`SharedFileService`) and what its surface writes of it:
 *   v2's response side and params form (task 448), v1's plain objects, string enums and unions
 *   (task 454).
 * - The two spec extensions of design §3.2's six `Config/NotYetHonoured` options are read into the
 *   SDK model and carried (D31) but not written: their effect is not stated exactly and no instance
 *   is observed (M5 design §3.2, re-owned to phase 3 by §5). Each use set off its default (`true`)
 *   raises `Config/NotYetHonoured` at Error, paired with its refused shape, so it is never ignored
 *   silently (P1). The other four are config keys, which the config's unhonoured-key report raises.
 */
export class GoModelShapeFinder {
  /**
   * @param parts - the placement, type and params services it asks.
   */
  constructor(private readonly parts: IGoModelShapeFinderParts) {}

  /**
   * Lists the shapes of one declared model: its placement, then what its surface does not write.
   *
   * @param definition - a declared model Go does not exclude.
   * @param resources - the written resources.
   * @param typeContext - the SDK model and its naming.
   * @returns the shapes, each naming the model.
   */
  listModelShapes(
    definition: IModelDefinition,
    resources: readonly IResourceModel[],
    typeContext: IGoTypeContext,
  ): IUnwritableShape[] {
    const problems = [
      ...this.parts.sharedFileService.listPlacementProblems(definition, resources, typeContext),
      ...(typeContext.namingContext.surface === GoSurface.v1
        ? this.listUnwrittenV1ModelParts(definition, typeContext)
        : this.listUnwrittenV2ModelParts(definition, typeContext)),
    ];
    return problems.map((problem) =>
      toGoNotYetWrittenShape(`model ${definition.name}: ${problem}`, definition.specPointer, null),
    );
  }

  /**
   * Finds each use of `x-stainless-nominal` or `x-stainless-go-rename-response-model` set to `true`
   * in what Go writes: a declared model's own type and properties, and the parameters of the written
   * methods of the written resources.
   *
   * @param model - the SDK model.
   * @returns per use, in that order, a shape owned by phase 3 and its `Config/NotYetHonoured` Error.
   */
  findUnhonouredExtensions(model: ISdkModel): ITargetInspection {
    const definitions = model.models.filter(
      ({ excludedTargets }) => !excludedTargets.includes(goTarget),
    );
    const parameters = listWrittenResources(model.resources).flatMap(({ methods }) =>
      listWrittenMethods(methods).flatMap(({ parameters: methodParameters }) => methodParameters),
    );
    const uses: IGoUnhonouredExtensionUse[] = [
      ...definitions.flatMap((definition) => this.listModelExtensionUses(definition)),
      ...parameters
        .filter(
          ({ excludedTargets, type }) =>
            !excludedTargets.includes(goTarget) && this.hasNominalType(type),
        )
        .map(({ wireName, specPointer }) => ({
          subject: `parameter ${wireName}`,
          extension: nominalExtension,
          specPointer,
        })),
    ];
    return {
      shapes: uses.map(({ subject, extension, specPointer }) =>
        toGoNotYetWrittenShape(`${subject}: ${extension}`, specPointer, null, goPhase3Owner),
      ),
      warnings: uses.map(({ subject, extension, specPointer }) => ({
        code: notYetHonouredCode,
        severity: DiagnosticSeverity.error,
        specPointer,
        description: `${subject}: ${extension} is not honoured yet (F23, ${goPhase3Owner})`,
      })),
    };
  }

  /** A model's own uses: the rename extension, its own nominal type, then each property's. */
  private listModelExtensionUses(definition: IModelDefinition): IGoUnhonouredExtensionUse[] {
    const subject = `model ${definition.name}`;
    const { specPointer } = definition;
    return [
      ...(definition.keepsGoParamsName
        ? [{ subject, extension: renameResponseModelExtension, specPointer }]
        : []),
      ...(definition.nonObjectType !== null && this.hasNominalType(definition.nonObjectType)
        ? [{ subject, extension: nominalExtension, specPointer }]
        : []),
      ...definition.properties
        .filter(
          ({ excludedTargets, type }) =>
            !excludedTargets.includes(goTarget) && this.hasNominalType(type),
        )
        .map((property) => ({
          subject: `${subject}: property ${property.wireName}`,
          extension: nominalExtension,
          specPointer: property.specPointer,
        })),
    ];
  }

  /** Whether a type is, or holds inline, a nominal enum or constant; a declared model is its own. */
  private hasNominalType(type: TypeReference): boolean {
    if (type.kind === TypeReferenceKind.enum || type.kind === TypeReferenceKind.constant) {
      return type.isNominal;
    }
    return this.listInlineTypes(type).some((inlineType) => this.hasNominalType(inlineType));
  }

  /** The types a type holds inline: an array's items, a union's variants, an object's properties and map values. */
  private listInlineTypes(type: TypeReference): TypeReference[] {
    if (type.kind === TypeReferenceKind.array) {
      return [type.items];
    }
    if (type.kind === TypeReferenceKind.union) {
      return type.variants.map((variant) => variant.type);
    }
    if (type.kind === TypeReferenceKind.object) {
      return [
        ...type.properties.map((property) => property.type),
        ...(type.additionalProperties === null ? [] : [type.additionalProperties]),
      ];
    }
    return [];
  }

  /**
   * What v2 cannot write of a model (task 448): its response side (`ResponseTypeService`), and the
   * params form of an object model requests use (`ParamTypeService`).
   */
  private listUnwrittenV2ModelParts(
    definition: IModelDefinition,
    typeContext: IGoTypeContext,
  ): string[] {
    const { responseTypeService, paramTypeService } = this.parts;
    const isParamFormRefused =
      definition.wireUse !== ModelWireUse.response &&
      responseTypeService.toModelKind(definition, typeContext) === GoModelKind.object &&
      !paramTypeService.isWrittenParamForm(definition, typeContext);
    return [
      ...responseTypeService.listUnwrittenModelParts(definition, typeContext),
      ...(isParamFormRefused ? ['its params form'] : []),
    ];
  }

  /**
   * What v1 cannot write of a model: anything but a plain object of written types, a string enum,
   * or a union `V1TypeService` writes.
   */
  private listUnwrittenV1ModelParts(
    definition: IModelDefinition,
    typeContext: IGoTypeContext,
  ): string[] {
    const kind = this.parts.v1TypeService.resolveModelKind(definition, typeContext);
    if (kind === null) {
      return [
        definition.nonObjectType?.kind === TypeReferenceKind.enum
          ? 'an enum v1 does not write: not a string enum, renamed or nominal, or a value with no observed Go name (ON-50)'
          : 'not a plain object, a string enum or a union of primitives and models',
      ];
    }
    return kind === GoModelKind.object
      ? this.parts.v1TypeService
          .listUnwrittenProperties(definition, typeContext)
          .map((wireName) => `property ${wireName}`)
      : [];
  }
}
