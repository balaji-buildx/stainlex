import {
  type IArrayTypeReference,
  type IClientOptionModel,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IParameterModel,
  isParameterRequiredInSignature,
  type IPrimitiveTypeReference,
  type ISdkModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableShapeKind } from '@stainlex/writer-kit';

import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueRenderer } from '../interfaces/i-test-value-renderer.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';

import type { TestValueObjectService } from './test-value-object.service.js';

/**
 * Derives the values the generated endpoint tests send, from the type alone (F35).
 *
 * @remarks
 * The SDK model carries types, not the spec's examples: a string is its own parameter name, a
 * number is `0`, a boolean is `true`, an enum is its first member (D41), a constant is its own
 * value, an array holds one item, a union is its first variant that has a value, and a model or
 * object is filled from its properties and, for a composition, the values of the models it composes
 * and of the first union variant of a part no object can merge. The same
 * type always yields the same text (P3). A model that contains itself is cut at its second
 * appearance, because a finite value cannot hold it.
 *
 * A test sends a request, so a reference to a model with a params model is filled from the params
 * model (F7, F21), and the params model's own fields are filled as its spec authors them.
 */
export class TestValueService implements ITestValueRenderer {
  /**
   * @param parts - the services that case keys, derive scalar values, name models, decide a
   *   composition of scalars and record what no value satisfies.
   * @param testValueObjectService - fills objects and declared models, calling back into this
   *   service for each property through the scope.
   */
  constructor(
    private readonly parts: ITestValueParts,
    private readonly testValueObjectService: TestValueObjectService,
  ) {}

  /**
   * Derives a value for a type.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value, in which
   *   case the property is left out.
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.renderPrimitiveValue(type, name, context);
      case TypeReferenceKind.array:
        return this.renderArrayValue(type, name, context);
      case TypeReferenceKind.object:
        return this.testValueObjectService.renderObject(type, name, this.toScope(context), null);
      case TypeReferenceKind.model:
        return this.testValueObjectService.renderModel(type, name, this.toScope(context), null);
      case TypeReferenceKind.enum:
        return this.parts.scalarValueService.renderEnumValue(type);
      case TypeReferenceKind.constant:
        return this.parts.scalarValueService.renderLiteral(type.value);
      case TypeReferenceKind.union:
        return this.renderUnionValue(type, name, context);
    }
  }

  /**
   * Writes a placeholder for a required client option: `'My API Key'` for a string.
   *
   * @param option - the client option.
   * @param model - the SDK model, whose casing words the label.
   * @returns the value as TypeScript.
   */
  renderOptionValue(option: IClientOptionModel, model: ISdkModel): string {
    return option.type === PrimitiveKind.string || option.type === PrimitiveKind.unknown
      ? `'My ${this.parts.typeScriptNamingService.toTitleWords(option.name, model.casing)}'`
      : this.parts.scalarValueService.renderUnconstrained(option.type, option.name);
  }

  /**
   * Selects the body fields of a params object a test fills, by the body's object keywords
   * (`FieldSelectionService`, T4), recording a body no selection satisfies.
   *
   * @param fields - the params object's body fields, in spec order.
   * @param constraints - what the body says of its fields as a whole, `IMethodModel.paramsObjectConstraints`.
   * @param context - whether optional fields are filled, and where a refusal is recorded.
   * @returns the fields to fill, in the order given.
   * @throws UnwritableSdkModelException when no selection satisfies the body and no finding is
   *   being collected.
   */
  selectParamsFields(
    fields: readonly IParameterModel[],
    constraints: IObjectConstraintsModel | null,
    context: ITestValueContext,
  ): IParameterModel[] {
    const testFields = fields.map((parameter) => ({
      wireName: parameter.wireName,
      isRequired: isParameterRequiredInSignature(parameter),
      isReadOnly: false,
    }));
    const selection = this.parts.fieldSelectionService.selectFields(
      testFields,
      constraints,
      context.includesOptional,
      [],
    );
    if (selection.refusal !== null) {
      this.parts.testValueFindingService.recordValueRefusal('params', selection.refusal, context);
    }
    const names = selection.fields.map(({ wireName }) => wireName);
    return fields.filter(({ wireName }) => names.includes(wireName));
  }

  /**
   * Writes the entries a params object sends for the declared models its body composes
   * (`TestValueObjectService.renderComposedEntries`).
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param ownWireNames - the params object's own fields, which a composed model's field of the
   *   same name yields to, so no key is written twice.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one `key: value` entry per field, in composition order.
   */
  renderComposedEntries(
    composedModels: readonly IModelTypeReference[],
    ownWireNames: readonly string[],
    context: ITestValueContext,
  ): string[] {
    return this.testValueObjectService.renderComposedEntries(
      composedModels,
      ownWireNames,
      this.toScope(context),
    );
  }

  /**
   * Writes a list of `max(minItems, 1)` elements, cut to `maxItems`, each the element's value, and
   * `[]` for `maxItems` of `0`.
   *
   * @returns the list, or `null` when the schema asks for elements that no value can be given: a
   *   `minItems` above `maxItems`, or an element with no finite value. Either is recorded as a finding
   *   for the finder (once, when the element already recorded its own).
   * @throws UnwritableSdkModelException when such a list is met and no finding is being collected.
   */
  private renderArrayValue(
    type: IArrayTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const { minItems, maxItems } = type;
    if (minItems !== null && maxItems !== null && minItems > maxItems) {
      return this.parts.testValueFindingService.recordValueRefusal(
        name,
        `a list of at least ${String(minItems)} items and at most ${String(maxItems)}`,
        context,
      );
    }
    const count = Math.min(Math.max(minItems ?? 0, 1), maxItems ?? Infinity);
    return count === 0 ? '[]' : this.renderListItems(type, count, name, context);
  }

  /**
   * Writes a list of `count` copies of the element's value. An element with no finite value gives
   * an empty list when the list may be empty, else a refusal.
   */
  private renderListItems(
    type: IArrayTypeReference,
    count: number,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const shapeCount = context.findings?.shapes.length ?? 0;
    const item = this.renderValue(type.items, name, context);
    if (item !== null) {
      return `[${Array<string>(count).fill(item).join(', ')}]`;
    }
    return this.refuseValuelessItems(type, name, shapeCount, context);
  }

  /**
   * Handles a list whose element has no finite value: an empty list when the list may be empty, else
   * a refusal, recorded here only when the element did not already record its own.
   */
  private refuseValuelessItems(
    type: IArrayTypeReference,
    name: string,
    shapeCount: number,
    context: ITestValueContext,
  ): string | null {
    const minItems = type.minItems ?? 0;
    if (minItems === 0) {
      return '[]';
    }
    const isItemRecorded = (context.findings?.shapes.length ?? 0) > shapeCount;
    return isItemRecorded
      ? null
      : this.parts.testValueFindingService.recordValueRefusal(
          name,
          `a list of at least ${String(minItems)} items whose item has no finite value`,
          context,
        );
  }

  /**
   * Writes a primitive's value (`ScalarValueService`). When no value satisfies the schema it is
   * recorded as a finding and the value is `null`.
   *
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  private renderPrimitiveValue(
    type: IPrimitiveTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const value = this.parts.scalarValueService.renderPrimitive(type, name);
    return (
      value ??
      this.parts.testValueFindingService.recordValueRefusal(
        name,
        this.parts.scalarValueService.describeUnsatisfiable(type),
        context,
      )
    );
  }

  /**
   * Writes the value of a union: the first variant that can be filled with no refusal, which for a
   * variant of a discriminated union selects that variant (T10).
   *
   * @remarks
   * A variant that needs a value no test can give (a required list whose item is a model already
   * being filled, as a recursive group's children are) is skipped for the next variant, which may be
   * the leaf the recursion ends in. Each variant is probed against a scratch findings collector, which
   * never throws and records nothing real, so the finder and the writer pick the same variant (P3).
   * Any `testValue` refusal skips a variant (a pattern no value can match, lengths that cross, a model
   * in progress), not only recursion; this is stainlex's own rule, UNCONFIRMED against Stainless.
   * Only a `testValue` refusal skips a variant: a composition of scalars that has no value
   * (`unsatisfiableComposition`) is still recorded by the first variant, as before. When no variant is
   * clean, the first that has a value is written as before and records the refusal.
   *
   * @returns the value, or `null` when no variant can hold a finite value.
   */
  private renderUnionValue(
    union: IUnionTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    for (const variant of union.variants) {
      const value = this.probeVariantValue(variant, union.discriminatorProperty, name, context);
      if (value !== null) {
        return value;
      }
    }
    for (const variant of union.variants) {
      const value = this.renderVariantValue(variant, union.discriminatorProperty, name, context);
      if (value !== null) {
        return value;
      }
    }
    return null;
  }

  /**
   * Writes one variant's value against a scratch findings collector, and keeps it only when nothing
   * `testValue` was refused on the way, so a variant that needs a value no test can give is skipped.
   * Any other refusal is written again against the real collector, so it is recorded (or thrown) as
   * it always was.
   *
   * @returns the value, or `null` when the variant has none or needs a refused `testValue`.
   */
  private probeVariantValue(
    variant: IUnionVariantModel,
    discriminatorProperty: string | null,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const probeFindings: ITestValueFindings = {
      shapes: [],
      subject: context.findings?.subject ?? name,
      specPointer: context.findings?.specPointer ?? null,
    };
    const value = this.renderVariantValue(variant, discriminatorProperty, name, {
      ...context,
      findings: probeFindings,
    });
    const isValueless = probeFindings.shapes.some(
      (shape) => shape.kind === UnwritableShapeKind.testValue,
    );
    if (isValueless) {
      return null;
    }
    return probeFindings.shapes.length === 0
      ? value
      : this.renderVariantValue(variant, discriminatorProperty, name, context);
  }

  /**
   * Writes one variant's value, with the discriminator property set to the variant's discriminator
   * value when the union has one and the variant is an object or a model.
   */
  private renderVariantValue(
    variant: IUnionVariantModel,
    discriminatorProperty: string | null,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const { type, discriminatorValue } = variant;
    const discriminator =
      discriminatorProperty === null || discriminatorValue === null
        ? null
        : { propertyName: discriminatorProperty, value: discriminatorValue };
    if (type.kind === TypeReferenceKind.object) {
      return this.testValueObjectService.renderObject(
        type,
        name,
        this.toScope(context),
        discriminator,
      );
    }
    if (type.kind === TypeReferenceKind.model) {
      return this.testValueObjectService.renderModel(
        type,
        name,
        this.toScope(context),
        discriminator,
      );
    }
    return this.renderValue(type, name, context);
  }

  /**
   * Adds this service as the writer of each property, so the object service can call back into it.
   */
  private toScope(context: ITestValueContext): ITestValueScope {
    return { ...context, renderer: this };
  }
}
