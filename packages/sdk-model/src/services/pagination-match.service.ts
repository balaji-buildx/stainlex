import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { IPaginationPropertyModel } from '../interfaces/i-pagination-property-model.js';
import type { IPaginationSchemeModel } from '../interfaces/i-pagination-scheme-model.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/**
 * The request purposes a method must take as a parameter for a scheme to fit it: what carries the
 * next page. The previous-page parameters and the page size are optional.
 */
const nextPageParameterPurposes: readonly string[] = [
  'next_cursor_param',
  'next_cursor_id_param',
  'offset_count_param',
  'page_number_param',
];

/** The family of integers and numbers, which a fragment's `integer` or `number` matches alike. */
const numberFamily: string = PrimitiveKind.number;

/** The family of a fragment with no `type`, which fits a field of any type. */
const unknownFamily: string = PrimitiveKind.unknown;

/**
 * Tells whether a pagination scheme fits a method (F13), by the name and type of the fields its
 * purposes tag, and finds the type of one item.
 *
 * @remarks
 * A scheme fits when:
 * - each next-page parameter it tags is one of the method's parameters, of that name, in the
 *   scheme's `param_location` and of a compatible type;
 * - its `items` field is an array at that path of the response (or the response itself is the
 *   array, with `is_top_level_array`), and each other response field it tags, the ones read from
 *   a header aside, is at its path with a compatible type;
 * - each item field it tags (`cursor_item_id`) is a field of the item type.
 *
 * A method whose response is unwrapped from an envelope never fits, because a page needs the
 * envelope's other fields; {@link fitsBesideUnwrap} tells when that unwrap alone stops it. Types
 * are compared by family (string, number, boolean, array, object), and a fragment with no `type`
 * fits any; the precise rule Stainless uses is UNCONFIRMED (D38).
 */
export class PaginationMatchService {
  /**
   * Finds the type of one item of a method's response, if the scheme fits the method.
   *
   * @param method - the method.
   * @param scheme - the scheme.
   * @param models - the declared models, for a model-typed response or item.
   * @returns the item type, or `null` when the scheme does not fit.
   */
  matchItemType(
    method: IMethodModel,
    scheme: IPaginationSchemeModel,
    models: readonly IModelDefinition[],
  ): TypeReference | null {
    if (
      !this.hasNextPageParameters(method, scheme, models) ||
      method.responseEnvelopeProperty !== null ||
      method.responseType === null
    ) {
      return null;
    }
    const itemType = this.findItemType(scheme, method.responseType, models);
    const pageFields = scheme.responseProperties.filter(
      ({ paginationPurpose, fromHeader, isItemField }) =>
        paginationPurpose !== null &&
        paginationPurpose !== 'items' &&
        fromHeader === null &&
        !isItemField,
    );
    const itemFields = scheme.responseProperties.filter(
      ({ paginationPurpose, isItemField }) => paginationPurpose !== null && isItemField,
    );
    const isFitting =
      itemType !== null &&
      pageFields.every((field) => this.hasField(method.responseType, field, models)) &&
      itemFields.every((field) => this.hasField(itemType, field, models));
    return isFitting ? itemType : null;
  }

  /**
   * Tells whether a scheme would fit a method but for the method's unwrapped response (F13,
   * ruling T43-a): the next-page parameters fit, and the unwrapped value is the scheme's items
   * array, because the scheme's `items` field is the property unwrapped. A scheme that reads the
   * body as the items (`is_top_level_array`) never counts: the wire body is the object envelope,
   * which such a scheme does not fit before the unwrap either.
   *
   * @param method - a method whose response is unwrapped from an envelope.
   * @param scheme - the scheme.
   * @param models - the declared models.
   * @returns `true` when only the unwrap stops the scheme fitting. The envelope's other page
   *   fields are not in the SDK model, so they are not compared (UNCONFIRMED, D38).
   */
  fitsBesideUnwrap(
    method: IMethodModel,
    scheme: IPaginationSchemeModel,
    models: readonly IModelDefinition[],
  ): boolean {
    const { responseEnvelopeProperty, responseType } = method;
    const items = scheme.responseProperties.find(
      ({ paginationPurpose }) => paginationPurpose === 'items',
    );
    const isItemsUnwrapped =
      items !== undefined &&
      !items.isTopLevelArray &&
      items.path.join('.') === responseEnvelopeProperty;
    return (
      responseEnvelopeProperty !== null &&
      responseType?.kind === TypeReferenceKind.array &&
      isItemsUnwrapped &&
      this.hasNextPageParameters(method, scheme, models)
    );
  }

  /** Tells whether each next-page parameter the scheme tags is one of the method's, as it is sent. */
  private hasNextPageParameters(
    method: IMethodModel,
    scheme: IPaginationSchemeModel,
    models: readonly IModelDefinition[],
  ): boolean {
    return scheme.requestProperties
      .filter(({ paginationPurpose }) =>
        nextPageParameterPurposes.includes(paginationPurpose ?? ''),
      )
      .every((field) =>
        method.parameters.some(
          ({ wireName, location, type }) =>
            wireName === field.wireName &&
            location === scheme.paramLocation &&
            this.isCompatible(field.type, type, models),
        ),
      );
  }

  /** Finds the item type at the scheme's `items` field, or `null` when it is not an array there. */
  private findItemType(
    scheme: IPaginationSchemeModel,
    responseType: TypeReference,
    models: readonly IModelDefinition[],
  ): TypeReference | null {
    const items = scheme.responseProperties.find(
      ({ paginationPurpose }) => paginationPurpose === 'items',
    );
    if (items === undefined) {
      return null;
    }
    const itemsType = items.isTopLevelArray
      ? responseType
      : this.findField(responseType, items.path, models)?.type;
    return itemsType?.kind === TypeReferenceKind.array ? itemsType.items : null;
  }

  /** Tells whether a type has a field at the fragment's path, of a compatible type. */
  private hasField(
    type: TypeReference | null,
    field: IPaginationPropertyModel,
    models: readonly IModelDefinition[],
  ): boolean {
    const found = type === null ? null : this.findField(type, field.path, models);
    return found !== null && this.isCompatible(field.type, found.type, models);
  }

  /** Follows a path of wire names down nested objects and models. */
  private findField(
    type: TypeReference,
    path: readonly string[],
    models: readonly IModelDefinition[],
  ): IPropertyModel | null {
    const [wireName, ...rest] = path;
    const field = this.listFields(type, models).find((property) => property.wireName === wireName);
    if (field === undefined || rest.length === 0) {
      return field ?? null;
    }
    return this.findField(field.type, rest, models);
  }

  /** Lists an object's or a declared model's fields, those of the models it composes included. */
  private listFields(type: TypeReference, models: readonly IModelDefinition[]): IPropertyModel[] {
    if (type.kind === TypeReferenceKind.object) {
      return [
        ...type.properties,
        ...type.composedModels.flatMap((composed) => this.listFields(composed, models)),
      ];
    }
    if (type.kind !== TypeReferenceKind.model) {
      return [];
    }
    const definition = models.find(({ name }) => name === type.name);
    return definition === undefined
      ? []
      : [
          ...definition.properties,
          ...definition.composedModels.flatMap((composed) => this.listFields(composed, models)),
        ];
  }

  /** Tells whether a method's type has the family a fragment's type names. */
  private isCompatible(
    fragmentType: TypeReference,
    methodType: TypeReference,
    models: readonly IModelDefinition[],
  ): boolean {
    const fragmentFamily = this.toFamily(fragmentType, models);
    return fragmentFamily === unknownFamily || fragmentFamily === this.toFamily(methodType, models);
  }

  /**
   * Names a type's family: a primitive's (integer and number are one), the kind of an array,
   * object or union, and a model's object or its non-object type's family.
   */
  private toFamily(type: TypeReference, models: readonly IModelDefinition[]): string {
    if (type.kind === TypeReferenceKind.model) {
      const nonObject = models.find(({ name }) => name === type.name)?.nonObjectType ?? null;
      return nonObject === null ? TypeReferenceKind.object : this.toFamily(nonObject, models);
    }
    if (type.kind === TypeReferenceKind.primitive || type.kind === TypeReferenceKind.enum) {
      return this.toPrimitiveFamily(type.primitive);
    }
    return type.kind === TypeReferenceKind.constant ? typeof type.value : type.kind;
  }

  /** Names a scalar's family: integers and numbers are one. */
  private toPrimitiveFamily(primitive: PrimitiveKind): string {
    return primitive === PrimitiveKind.integer ? numberFamily : primitive;
  }
}
