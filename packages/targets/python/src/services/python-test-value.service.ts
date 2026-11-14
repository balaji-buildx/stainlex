import {
  type IArrayTypeReference,
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IObjectTypeReference,
  type IUnionTypeReference,
  type IUnionVariantModel,
  type IPrimitiveTypeReference,
  type IPropertyModel,
  type IParameterModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IPythonDiscriminatorValue } from '../interfaces/i-python-discriminator-value.js';
import type { IPythonTestValueContext } from '../interfaces/i-python-test-value-context.js';
import type { PythonNamingService } from './python-naming.service.js';
import type { PythonScalarValueService } from './python-scalar-value.service.js';
import type { PythonTestExampleService } from './python-test-example.service.js';

/** The file every generated upload test sends (`A tests/api_resources/beta/test_files.py:232@40155da`). */
const fileValue = 'b"Example data"';

/** The scalars whose value is fixed: `True`, and the file every upload test sends. */
const fixedPrimitiveValues: ReadonlyMap<PrimitiveKind, string> = new Map([
  [PrimitiveKind.boolean, 'True'],
  [PrimitiveKind.file, fileValue],
]);

/**
 * Derives, as Python source, the values the generated resource tests send (F35's value rules, as
 * `wiki/02-spec/f35-tests-and-mock-server-status.md` records them for the TypeScript writer).
 *
 * @remarks
 * - A spec example is taken, or refused, by `PythonTestExampleService` (M2c task 123).
 * - Otherwise: a string or number within its bounds (`PythonScalarValueService`); a boolean is
 *   `True`; an enum is its first member (D41); a constant is its value; a list holds
 *   `max(1, minItems)` items; a union is its first variant with a value, a discriminated one's
 *   variant carrying its `discriminatorValue`; a model or object is a dict of its required
 *   properties, and of every property for `_with_all_params`, read-only ones left out. A model with
 *   a params model is filled from the params model (F7).
 * - Fail-safe until the writer-kit deriver lands (ON-67, tasks 473 and 474): a value that needs a
 *   rule this service does not apply records a refusal, naming the rule, in `context.refusals` and
 *   is `null`; the method is then left untested and reported, never written with a wrong or dropped
 *   value. The rules: a string `pattern`, the `byte` format, a value cut by recursion (D1-a, and a
 *   declared model at its second appearance), an exclusive `oneOf` with no discriminator, an example
 *   the schema refuses or an object example, an object with `objectConstraints`, and a selected
 *   property with no value.
 */
export class PythonTestValueService {
  /**
   * @param pythonNamingService - names a dict key as the params `TypedDict` declares it.
   * @param pythonScalarValueService - derives a scalar within its bounds and writes literals.
   * @param pythonTestExampleService - takes or refuses a spec example.
   */
  constructor(
    private readonly pythonNamingService: PythonNamingService,
    private readonly pythonScalarValueService: PythonScalarValueService,
    private readonly pythonTestExampleService: PythonTestExampleService,
  ) {}

  /**
   * Derives one value.
   *
   * @param type - the type to give a value.
   * @param name - the argument or property the value is for, which a string takes as its text.
   * @param example - the spec example, `null` for none.
   * @param context - the written models and whether optional properties are filled.
   * @returns the value as Python, or `null` when no finite value holds the type.
   */
  renderValue(
    type: TypeReference,
    name: string,
    example: IParameterModel['example'],
    context: IPythonTestValueContext,
  ): string | null {
    return example === null
      ? this.renderFromType(type, name, context)
      : this.pythonTestExampleService.renderExample(type, name, example, context);
  }

  /** Derives a value from the type alone, by its kind. */
  private renderFromType(
    type: TypeReference,
    name: string,
    context: IPythonTestValueContext,
  ): string | null {
    if (type.kind === TypeReferenceKind.primitive) {
      const refusal = this.pythonScalarValueService.findScalarRefusal(type);
      if (refusal !== null) {
        context.refusals.push(`${name}: ${refusal}`);
        return null;
      }
      return this.renderPrimitive(type, name);
    }
    if (type.kind === TypeReferenceKind.enum) {
      return this.pythonScalarValueService.renderLiteral(type.members[0]?.value ?? null);
    }
    return type.kind === TypeReferenceKind.constant
      ? this.pythonScalarValueService.renderLiteral(type.value)
      : this.renderComposite(type, name, context);
  }

  /** A list's, a union's, an object's or a model's value. */
  private renderComposite(
    type: IArrayTypeReference | IUnionTypeReference | IObjectTypeReference | IModelTypeReference,
    name: string,
    context: IPythonTestValueContext,
  ): string | null {
    switch (type.kind) {
      case TypeReferenceKind.array: {
        const item = this.renderValue(type.items, name, null, context);
        const count = this.pythonScalarValueService.countItems(type);
        return item === null && count > 0 ? null : `[${Array(count).fill(item).join(', ')}]`;
      }
      case TypeReferenceKind.union:
        return this.renderUnion(type, name, context);
      case TypeReferenceKind.object:
        return this.renderObject(type.properties, type.objectConstraints, context);
      case TypeReferenceKind.model:
        return this.renderModel(type.name, context);
    }
  }

  /**
   * A union's value: its first variant with a value and no refusal. An exclusive `oneOf` of several
   * variants with no discriminator is refused, since no check proves the value matches exactly one
   * (ON-67). A discriminated union's variant carries its own `discriminatorValue`, so the value names
   * exactly that variant (`toDiscriminator`, TypeScript `test-value-variant.service.ts:76-84`); a
   * variant with none is skipped. When no variant is clean, the first variant's first refusal is
   * recorded, so the warning names the rule.
   */
  private renderUnion(
    type: IUnionTypeReference,
    name: string,
    context: IPythonTestValueContext,
  ): string | null {
    const { discriminatorProperty } = type;
    if (type.isExclusive && type.variants.length > 1 && discriminatorProperty === null) {
      context.refusals.push(`${name}: a oneOf, which needs oneOf exclusivity`);
      return null;
    }
    const variantRefusals: string[] = [];
    for (const variant of type.variants) {
      const value = this.renderVariant(type, variant, name, {
        ...context,
        refusals: variantRefusals,
      });
      if (value !== null) {
        return value;
      }
    }
    context.refusals.push(variantRefusals[0] ?? `${name}: a union no variant of which has a value`);
    return null;
  }

  /**
   * One variant's value, carrying its discriminator value in a discriminated union; `null`, with the
   * reason recorded in `context.refusals`, when it has none or records a refusal.
   */
  private renderVariant(
    type: IUnionTypeReference,
    variant: IUnionVariantModel,
    name: string,
    context: IPythonTestValueContext,
  ): string | null {
    const discriminator = this.toDiscriminator(
      type.discriminatorProperty,
      variant.discriminatorValue,
    );
    if (type.discriminatorProperty !== null && discriminator === null) {
      context.refusals.push(`${name}: a discriminated variant with no discriminator value`);
      return null;
    }
    const probe = { ...context, refusals: [], discriminator };
    const value = this.renderValue(variant.type, name, null, probe);
    context.refusals.push(...probe.refusals);
    return probe.refusals.length === 0 ? value : null;
  }

  /** The discriminator a variant carries, or `null` for an undiscriminated union or a variant with no value. */
  private toDiscriminator(
    property: string | null,
    value: string | null,
  ): IPythonDiscriminatorValue | null {
    return property === null || value === null ? null : { property, value };
  }

  /** A scalar's value: a bounded number, `True`, the file, else a bounded string; `null` for none. */
  private renderPrimitive(type: IPrimitiveTypeReference, name: string): string | null {
    const { primitive } = type;
    const { pythonScalarValueService } = this;
    if (primitive === PrimitiveKind.integer || primitive === PrimitiveKind.number) {
      const value = pythonScalarValueService.deriveNumber(type);
      return value === null ? null : String(value);
    }
    const fixed = fixedPrimitiveValues.get(primitive);
    if (fixed !== undefined) {
      return fixed;
    }
    const text = pythonScalarValueService.deriveString(type, name);
    return text === null ? null : pythonScalarValueService.renderLiteral(text);
  }

  /**
   * A declared model's value, from its params model when it has one; refused when it holds itself
   * (its second appearance), and `null` for a model the writer does not declare.
   */
  private renderModel(modelName: string, context: IPythonTestValueContext): string | null {
    const definition = context.modelsByName.get(modelName);
    if (definition === undefined) {
      return null;
    }
    if (context.enteredModels.includes(modelName)) {
      context.refusals.push(`${modelName}: a model that holds itself, cut by recursion`);
      return null;
    }
    const filled =
      definition.paramsModelName === null
        ? definition
        : (context.modelsByName.get(definition.paramsModelName) ?? definition);
    const inner = { ...context, enteredModels: [...context.enteredModels, modelName] };
    if (filled.nonObjectType !== null && context.discriminator === null) {
      return this.renderValue(filled.nonObjectType, modelName, null, inner);
    }
    return this.renderObject(this.listProperties(filled, inner), filled.objectConstraints, inner);
  }

  /** A model's own properties and those of the models it composes, the first of a name winning. */
  private listProperties(
    definition: IModelDefinition,
    context: IPythonTestValueContext,
  ): IPropertyModel[] {
    const composed = definition.composedModels.flatMap(({ name }) => {
      const part = context.modelsByName.get(name);
      return part === undefined ? [] : this.listProperties(part, context);
    });
    const properties = [...definition.properties, ...composed];
    return properties.filter(
      (property, index) =>
        properties.findIndex(({ wireName }) => wireName === property.wireName) === index,
    );
  }

  /**
   * An object's dict, refused when it has `objectConstraints` (an undeclared required name, required
   * alternatives, `minProperties`/`maxProperties`, forbidden sets), which no rule here satisfies
   * (ON-67; lifting it is task 474's), or when a discriminator it must carry is not a property of it.
   */
  private renderObject(
    properties: readonly IPropertyModel[],
    constraints: IObjectConstraintsModel | null,
    context: IPythonTestValueContext,
  ): string | null {
    if (constraints !== null) {
      context.refusals.push(`an object with ${this.describeConstraints(constraints)}`);
      return null;
    }
    const { discriminator } = context;
    const isCarried =
      discriminator === null ||
      properties.some(({ wireName }) => wireName === discriminator.property);
    if (!isCarried) {
      context.refusals.push(
        `${discriminator.property}: a variant without its discriminator property`,
      );
      return null;
    }
    return this.renderProperties(properties, context);
  }

  /** Names an object's constraints, for its refusal. */
  private describeConstraints(constraints: IObjectConstraintsModel): string {
    const { minProperties, maxProperties } = constraints;
    const parts = [
      constraints.undeclaredRequired.length > 0 ? 'undeclared required properties' : null,
      constraints.requiredAlternatives.length > 0 ? 'required alternatives' : null,
      minProperties === null && maxProperties === null ? null : 'a property count',
      constraints.forbiddenSets.length > 0 ? 'forbidden property sets' : null,
      constraints.composedRequired.length > 0 ? 'required names from its compositions' : null,
    ].filter((part) => part !== null);
    return `object constraints (${parts.join(', ')})`;
  }

  /**
   * A dict of the properties a request sends: the required ones, or all for all-params, and a
   * discriminated variant's discriminator written as its value; `null` when a selected one has none.
   */
  private renderProperties(
    properties: readonly IPropertyModel[],
    context: IPythonTestValueContext,
  ): string | null {
    const discriminatorProperty = context.discriminator?.property ?? null;
    const discriminatorValue = context.discriminator?.value ?? '';
    const inner = { ...context, discriminator: null };
    const entries = properties
      .filter(
        ({ isReadOnly, isRequired, wireName }) =>
          wireName === discriminatorProperty ||
          (!isReadOnly && (isRequired || context.isAllParams)),
      )
      .map(({ wireName, type, example }) => {
        const value =
          wireName === discriminatorProperty
            ? this.pythonScalarValueService.renderLiteral(discriminatorValue)
            : this.renderValue(type, wireName, example, inner);
        if (value === null) {
          context.refusals.push(`${wireName}: a property with no value`);
          return null;
        }
        return `${JSON.stringify(this.pythonNamingService.toMemberName(wireName))}: ${value}`;
      });
    const written = entries.filter((entry) => entry !== null);
    return written.length === entries.length ? `{${written.join(', ')}}` : null;
  }
}
