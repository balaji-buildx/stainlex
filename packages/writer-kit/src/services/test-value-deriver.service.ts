import {
  ArrayFormat,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IParameterModel,
  isParameterRequiredInSignature,
  type IPrimitiveTypeReference,
  type IUnionTypeReference,
  type IUnionVariantModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestFileValue } from '../interfaces/i-test-file-value.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { ITestValueOutcome } from '../interfaces/i-test-value-outcome.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueRenderer } from '../interfaces/i-test-value-renderer.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { TestValueListService } from './test-value-list.service.js';
import type { TestValueObjectService } from './test-value-object.service.js';

/**
 * Derives the values the generated endpoint tests send, from the type alone (F35), for any target:
 * each target writes the structured value in its own language (task 473).
 *
 * @remarks
 * A valid spec example is the value of the parameter or property it documents (M2c task 123).
 * Otherwise a string is its own parameter name, a
 * number is `0`, a boolean is `true`, an enum is its first member (D41), a constant is its own
 * value, an array holds one item, a union is its first variant that has a value, and a model or
 * object is filled from its properties and, for a composition, the values of the models it composes
 * and of the first union variant of a part no object can merge. The same
 * type always yields the same value (P3). A model that contains itself is cut at its second
 * appearance, because a finite value cannot hold it.
 *
 * A test sends a request, so a reference to a model with a params model is filled from the params
 * model (F7, F21), and the params model's own fields are filled as its spec authors them. Where a
 * target writes a model under another name, the context's `ITestValueTypeReader` says so.
 *
 * Every value is derived as a structured value (`TestValue`), so a union's value can be checked
 * against its variants before it is chosen (T8a), and the target writes it last.
 */
export class TestValueDeriverService implements ITestValueRenderer {
  /**
   * @param parts - the services that derive scalar values, choose a union's variant and record what
   *   no value satisfies.
   * @param testValueObjectService - fills objects and declared models, calling back into this
   *   service for each property through the scope.
   * @param testValueListService - gives a list its elements, calling back into this service for
   *   the element's value through the scope.
   */
  constructor(
    private readonly parts: ITestValueParts,
    private readonly testValueObjectService: TestValueObjectService,
    private readonly testValueListService: TestValueListService,
  ) {}

  /**
   * Derives a value for a type and takes out what has no valid derivation
   * (`TestValueOmissionService.pruneValue`, T11).
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @param example - the spec example of the parameter, taken first when valid for the type
   *   (`deriveValue`); `null` for none.
   * @returns the value, or `null` when the type cannot hold a finite value or a value with no
   *   derivation blocks it; the optional entries left out; the values that block it.
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  derivePrunedValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example: IParameterModel['example'],
  ): ITestValueOutcome<TestValue | null> {
    const value = this.deriveValue(type, name, context, example);
    return value === null
      ? { result: null, leftOut: [], blocking: [] }
      : this.parts.testValueOmissionService.pruneValue(value);
  }

  /**
   * Derives and prunes a query parameter's value as `derivePrunedValue` does, except that a
   * value holding an object inside a list, at any depth, has no valid derivation (T15): TypeScript's
   * runtime refuses to encode it (`encodeArrayItem`). Python's runtime sends it, but in no form the
   * spec's `style: form`, `explode: true` reading takes as a list of objects: `key[sub]=v` under
   * `repeat`, `key[][sub]=v` under `brackets`, and under `comma` the item's `str()`, a Python dict's
   * text (`_qs.py:_stringify_array`; the same encoding as `_qs.py:_stringify_item` of the pinned
   * anthropic-sdk-python 0.90.0 and lithic-python 0.130.0), so the rule holds for Python too (task
   * 474). How Prism reads the bracketed form is
   * UNCONFIRMED; the rule only ever skips. Whether Stainless leaves such a parameter out of its tests
   * is UNCONFIRMED.
   *
   * Under `query_settings.array_format: comma` an example list of several items is not taken: the
   * SDK sends it as `{name}=a,b`, which a mock reading the spec's default `style: form`,
   * `explode: true` takes as the one item `a,b` (Prism 5.16.0 refuses it against an enum with 422;
   * task 138). The value is derived from the type instead, one item, which every format sends alike.
   * Python's runtime comma-joins the same way (`_qs.py:_stringify_array`, from the same
   * `query_settings.array_format`, `ClientFileService.renderQs`), so the rule holds for it (task 474).
   * A list whose `minItems` asks for two or more has no valid derivation under `comma` (task 138 fix
   * 3 review): no comma-joined value reaches the mock as more than one item.
   *
   * @param type - the parameter's type.
   * @param name - the parameter's name, which a string takes as its text.
   * @param context - whether optional fields are filled, and where the findings are collected.
   * @param example - the spec example of the parameter, as `derivePrunedValue` takes it.
   * @returns as `derivePrunedValue`, with such a value as the one that blocks it.
   */
  deriveQueryValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example: IParameterModel['example'],
  ): ITestValueOutcome<TestValue | null> {
    const isCommaJoined = context.model.querySettings.arrayFormat === ArrayFormat.comma;
    const isJoinedExample = Array.isArray(example) && example.length > 1 && isCommaJoined;
    const outcome = this.derivePrunedValue(type, name, context, isJoinedExample ? null : example);
    const reason =
      outcome.result === null ? null : this.findQueryRefusal(outcome.result, isCommaJoined);
    if (reason === null) {
      return outcome;
    }
    const cause = this.parts.testValueFindingService.toOmittedValue(name, reason, context);
    return { result: null, leftOut: [], blocking: [cause] };
  }

  /**
   * Says why a query value cannot reach the mock as derived, worded to follow `is`: a list holding an
   * object (T15), or, sent comma-joined, a list of several items, which its `minItems` asked for.
   *
   * @param value - the derived value.
   * @param isCommaJoined - whether `query_settings.array_format` is `comma`.
   * @returns the reason, or `null` when the value can be sent.
   */
  private findQueryRefusal(value: TestValue, isCommaJoined: boolean): string | null {
    if (this.holdsObjectInList(value, false)) {
      return 'a list of objects, which a query string cannot encode';
    }
    return isCommaJoined && value.kind === TestValueKind.list && value.items.length > 1
      ? 'a list of at least two items, which the SDK sends comma-joined and the mock reads as one'
      : null;
  }

  /**
   * Derives a value for a type, as a structured value (T8a).
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @param example - the spec example of the property or parameter, `IPropertyModel.example` or
   *   `IParameterModel.example`: it is the value when valid for the type, else the value is derived
   *   from the type (M2c task 123); `null` for none.
   * @returns the value, or `null` when the type cannot hold a finite value.
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  deriveValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example: IParameterModel['example'] = null,
  ): TestValue | null {
    const exampleValue = this.parts.testValueMatchService.toValidExample(example, type, {
      typeReader: context.typeReader,
      enteredModels: [],
      isCoerced: context.isCoerced,
      isOneOfExclusive: false,
      isExcessPropertyRefused: false,
      isFormatExact: false,
    });
    return exampleValue ?? this.deriveValueFromType(type, name, context);
  }

  /**
   * Derives a value from the type alone, by the type's kind.
   *
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  private deriveValueFromType(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
  ): TestValue | null {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.derivePrimitiveValue(type, name, context);
      case TypeReferenceKind.array:
        return this.testValueListService.deriveArrayValue(type, name, this.toScope(context));
      case TypeReferenceKind.object:
        return this.testValueObjectService.deriveObject(type, name, this.toScope(context), null);
      case TypeReferenceKind.model:
        return this.testValueObjectService.deriveModel(type, name, this.toScope(context), null);
      case TypeReferenceKind.enum:
        return this.toTestValue(this.parts.scalarValueService.deriveEnumValue(type));
      case TypeReferenceKind.constant:
        return this.toTestValue(type.value);
      case TypeReferenceKind.union:
        return this.deriveUnionValue(type, name, context);
    }
  }

  /**
   * Selects the body fields of a params object a test fills, by the body's object keywords
   * (`FieldSelectionService`, T4).
   *
   * @param fields - the params object's body fields, in spec order.
   * @param constraints - what the body says of its fields as a whole, `IMethodModel.paramsObjectConstraints`.
   * @param context - whether optional fields are filled, and where the findings are collected.
   * @returns the fields to fill, in the order given, a field the body's keywords need marked
   *   `isRequired` (D4 review M2): in the test with optional params the fields `markNeeded` marks,
   *   and in the test with required params alone every selected field beside the required ones,
   *   which only `minProperties` or a required alternative selects there (task 474 fix round 2), so
   *   a needed field with no valid derivation blocks the test rather than being left out; when no
   *   selection satisfies the body (rulings D2-c, D4-b), the body as the value with no valid
   *   derivation that blocks the test (D4).
   */
  selectParamsFields(
    fields: readonly IParameterModel[],
    constraints: IObjectConstraintsModel | null,
    context: ITestValueContext,
  ): ITestValueOutcome<IParameterModel[]> {
    const testFields = fields.map((parameter) => ({
      wireName: parameter.wireName,
      isRequired: isParameterRequiredInSignature(parameter),
      isReadOnly: false,
      isWriteOnly: false,
    }));
    const selection = this.parts.fieldSelectionService.selectFields(
      testFields,
      constraints,
      context.includesOptional,
      [],
    );
    const result = fields.flatMap((parameter) => {
      const field = selection.fields.find(({ wireName }) => wireName === parameter.wireName);
      const isSelectedAsNeeded = field?.isRequired === true || !context.includesOptional;
      const isNeeded = isSelectedAsNeeded && !isParameterRequiredInSignature(parameter);
      return field === undefined ? [] : [isNeeded ? { ...parameter, isRequired: true } : parameter];
    });
    const blocking =
      selection.refusal === null
        ? []
        : [this.parts.testValueFindingService.toOmittedValue('params', selection.refusal, context)];
    return { result, leftOut: [], blocking };
  }

  /**
   * Collects the entries a params object sends for the declared models its body composes
   * (`TestValueObjectService.collectComposedEntries`), before the target drops the keys the params
   * object's own fields take and prunes the rest (`TestValueOmissionService.pruneObject`, T11).
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one entry per field, in composition order.
   */
  collectComposedEntries(
    composedModels: readonly IModelTypeReference[],
    context: ITestValueContext,
  ): ITestValueEntry[] {
    return this.testValueObjectService.collectComposedEntries(
      composedModels,
      this.toScope(context),
    );
  }

  /**
   * Whether a value holds an object inside a list, at any depth, as the runtime's query encoding
   * refuses: a list item that is an object, directly or through nested lists, or such a list
   * inside an object's entries.
   */
  private holdsObjectInList(value: TestValue, isInList: boolean): boolean {
    switch (value.kind) {
      case TestValueKind.list:
        return value.items.some((item) => this.holdsObjectInList(item, true));
      case TestValueKind.object:
        return (
          isInList || value.entries.some((entry) => this.holdsObjectInList(entry.value, false))
        );
      case TestValueKind.ambiguous:
        return this.holdsObjectInList(value.value, isInList);
      case TestValueKind.scalar:
      case TestValueKind.file:
      case TestValueKind.omitted:
        return false;
    }
  }

  /**
   * Derives a primitive's value (`ScalarValueService`). When no value satisfies the schema it is
   * recorded as a finding and the value is `null`. The `unknown` a recursive schema is cut to
   * (`isRecursionCut`, ruling D1-a) has no valid derivation (T11, D4).
   *
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  private derivePrimitiveValue(
    type: IPrimitiveTypeReference,
    name: string,
    context: ITestValueContext,
  ): TestValue | null {
    if (type.isRecursionCut) {
      const reason = 'a recursive schema cut where it recurs';
      return this.parts.testValueFindingService.toOmittedValue(name, reason, context);
    }
    const value = this.parts.scalarValueService.derivePrimitive(type, name);
    return value === null
      ? this.parts.testValueFindingService.recordValueRefusal(
          name,
          this.parts.scalarValueService.describeUnsatisfiable(type),
          context,
        )
      : this.toTestValue(value);
  }

  /**
   * Derives the value of a union: the variant `TestValueVariantService.chooseValue` chooses, which
   * for a `oneOf` is one value that matches no other variant when one exists (T8b), and for a
   * variant of a discriminated union sets that variant's discriminator value (T10).
   *
   * @returns the value, or `null` when no variant can hold a finite value.
   */
  private deriveUnionValue(
    union: IUnionTypeReference,
    name: string,
    context: ITestValueContext,
  ): TestValue | null {
    const options = union.variants.map((variant, variantIndex) => ({
      variantIndex,
      derive: (scope: ITestValueScope): TestValue | null =>
        this.deriveVariantValue(union, variant, name, scope),
    }));
    return this.parts.testValueVariantService.chooseValue(
      { union, options, holder: null },
      name,
      this.toScope(context),
    );
  }

  /**
   * Derives one variant's value, with the discriminator property set to the variant's discriminator
   * value when the union has one and the variant is an object or a model.
   */
  private deriveVariantValue(
    union: IUnionTypeReference,
    variant: IUnionVariantModel,
    name: string,
    scope: ITestValueScope,
  ): TestValue | null {
    const { type } = variant;
    const discriminator = this.parts.testValueVariantService.toDiscriminator(
      union,
      variant.discriminatorValue,
    );
    if (type.kind === TypeReferenceKind.object) {
      return this.testValueObjectService.deriveObject(type, name, scope, discriminator);
    }
    if (type.kind === TypeReferenceKind.model) {
      return this.testValueObjectService.deriveModel(type, name, scope, discriminator);
    }
    return this.deriveValue(type, name, scope);
  }

  /** Wraps a scalar as a structured value; a file is one already. */
  private toTestValue(value: string | number | boolean | ITestFileValue): TestValue {
    return typeof value === 'object' ? value : { kind: TestValueKind.scalar, value };
  }

  /**
   * Adds this service as the deriver of each property, so the object service can call back into it.
   */
  private toScope(context: ITestValueContext): ITestValueScope {
    return { ...context, renderer: this };
  }
}
