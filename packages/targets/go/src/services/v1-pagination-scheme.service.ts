import {
  HttpMethod,
  type IMethodModel,
  type IPaginationPropertyModel,
  type IPaginationSchemeModel,
  type IResourceModel,
  PaginationKind,
  ParameterLocation,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IUnwritableShape } from '@stainlex/writer-kit';

import { goPhase3Owner, toGoNotYetWrittenShape } from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoV1PageField, IGoV1PageScheme } from '../interfaces/i-go-v1-page-scheme.js';
import type { GoNamingService } from './go-naming.service.js';
import type { V1TypeService } from './v1-type.service.js';

/** The pages v1 writes, each pinned whole, for a refusal that names them. */
const writtenV1Pages =
  "L's forward cursor_id page (L:pagination.go:14-120@008aeaf) and K's next-cursor pages (K:pagination.go:13-133, 255-354@4b86a0d)";

/** The primitive each pagination purpose must have to be written. */
const purposePrimitives: ReadonlyMap<string, PrimitiveKind> = new Map([
  ['next_cursor_id_param', PrimitiveKind.string],
  ['next_cursor_param', PrimitiveKind.string],
  ['next_cursor_field', PrimitiveKind.string],
  ['cursor_item_id', PrimitiveKind.string],
  ['has_next_page', PrimitiveKind.boolean],
]);

/** A cursor page's fields, `<purpose>:<path>` sorted: the items and the next cursor, both top level. */
const topLevelCursorPlacement = /^items:[^.,]+,next_cursor_field:[^.,]+$/;

/** The same, with the next cursor in a top-level struct field that holds nothing else. */
const nestedCursorPlacement = /^holder:([^.,]+),items:[^.,]+,next_cursor_field:\1\.[^.,]+$/;

/** The Go type of each primitive a page field holds. */
const goPrimitiveTypes: ReadonlyMap<PrimitiveKind, string> = new Map([
  [PrimitiveKind.string, 'string'],
  [PrimitiveKind.boolean, 'bool'],
]);

/**
 * Decides which pagination schemes and paged methods the v1 surface writes (task 464-P), and
 * resolves each written scheme to its page.
 *
 * @remarks
 * Every form is sent in the query, with no `continue_on_empty_items`, no header and no top-level
 * array. v1 writes the three forms a pinned v1 SDK shows whole:
 * - **L's `cursor_id` page** (L:pagination.go:14-120@008aeaf): the items, `has_next_page`, and
 *   each item's id sent forward as the one request parameter.
 * - **K's next-cursor page** (K:pagination.go:255-354@4b86a0d): the items and a top-level
 *   next-cursor field, with no `has_next_page`.
 * - **K's nested next-cursor page** (K:pagination.go:13-133@4b86a0d): the items and a struct field
 *   holding only the next cursor (`page_info.after`).
 *
 * Every other scheme is an evidence gap owned by phase 3. That includes a next-cursor field with
 * `has_next_page`, which K shows only without `has_more` and L shows only with `cursor_id`.
 */
export class V1PaginationSchemeService {
  /**
   * @param goNamingService - names the page types.
   * @param v1TypeService - names the fields as v1 does and says what a model is written as.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly v1TypeService: V1TypeService,
  ) {}

  /**
   * Resolves a scheme to its v1 page.
   *
   * @param scheme - a configured scheme.
   * @param context - the SDK model and its naming, on v1.
   * @returns the page, or `null` when the scheme is in no form v1 writes.
   */
  resolveScheme(scheme: IPaginationSchemeModel, context: IGoTypeContext): IGoV1PageScheme | null {
    if (!this.isPlainScheme(scheme)) {
      return null;
    }
    if (this.isCursorIdForm(scheme)) {
      return this.resolveCursorIdPage(scheme, context);
    }
    return this.isCursorForm(scheme) ? this.resolveCursorPage(scheme, context) : null;
  }

  /**
   * Resolves every scheme v1 writes, in config order.
   *
   * @param context - the SDK model and its naming, on v1.
   * @returns the pages.
   */
  listPages(context: IGoTypeContext): IGoV1PageScheme[] {
    return context.model.paginationSchemes.flatMap((scheme) => {
      const page = this.resolveScheme(scheme, context);
      return page === null ? [] : [page];
    });
  }

  /**
   * Refuses a v1 paged method that v1 does not write: its scheme in a form no pinned v1 SDK shows
   * whole (phase 3), or a verb or item no pin pages (F23, as on v2).
   *
   * @param resource - the method's resource.
   * @param method - a written method.
   * @param context - the SDK model and its naming.
   * @returns the refusals; none for a method that is not paginated, not on v1, or written.
   */
  listShapes(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoTypeContext,
  ): IUnwritableShape[] {
    const { pagination } = method;
    if (pagination === null || context.namingContext.surface !== GoSurface.v1) {
      return [];
    }
    const subject = `method ${resource.name}.${method.name}: pagination scheme ${pagination.schemeName} on v1`;
    const scheme = context.model.paginationSchemes.find(
      ({ name }) => name === pagination.schemeName,
    );
    if (scheme === undefined) {
      return [
        toGoNotYetWrittenShape(`${subject}, which is not configured`, method.specPointer, null),
      ];
    }
    if (this.resolveScheme(scheme, context) === null) {
      const description = `${subject}, a ${scheme.kind} page in a form no pinned v1 Go SDK shows whole (v1 writes ${writtenV1Pages})`;
      return [toGoNotYetWrittenShape(description, method.specPointer, null, goPhase3Owner)];
    }
    return [
      ...(this.isWrittenItem(pagination.itemType, context)
        ? []
        : [`${subject}, of an item that is not a declared object model`]),
      ...(method.httpMethod === HttpMethod.get ? [] : [`${subject}, on a verb other than GET`]),
    ].map((description) => toGoNotYetWrittenShape(description, method.specPointer, null));
  }

  /** Whether a page's item is a non-nullable declared model v1 writes as a struct. */
  private isWrittenItem(itemType: TypeReference, context: IGoTypeContext): boolean {
    const definition =
      itemType.kind === TypeReferenceKind.model && !itemType.isNullable
        ? this.v1TypeService.findModel(itemType.name, context)
        : undefined;
    return (
      definition !== undefined &&
      this.v1TypeService.resolveModelKind(definition, context) === GoModelKind.object
    );
  }

  /**
   * Whether a scheme sends its cursor in the query, without `continue_on_empty_items`, with no
   * header or top-level-array field, each field of the type its purpose needs.
   */
  private isPlainScheme(scheme: IPaginationSchemeModel): boolean {
    return (
      scheme.paramLocation === ParameterLocation.query &&
      !scheme.continuesOnEmptyItems &&
      [...scheme.requestProperties, ...scheme.responseProperties].every(
        (property) =>
          property.fromHeader === null &&
          !property.isTopLevelArray &&
          this.hasWrittenType(property),
      )
    );
  }

  /**
   * Whether a scheme is L's page: `cursor_id`, the request only its forward id parameter, the
   * response only the top-level items and `has_next_page` and the items' id.
   */
  private isCursorIdForm({
    kind,
    requestProperties,
    responseProperties,
  }: IPaginationSchemeModel): boolean {
    return (
      kind === PaginationKind.cursorId &&
      this.listPurposes(requestProperties) === 'next_cursor_id_param' &&
      this.listPurposes(responseProperties) === 'cursor_item_id,has_next_page,items' &&
      responseProperties.length === 3 &&
      responseProperties.every(({ isItemField, path }) => isItemField || path.length === 1)
    );
  }

  /**
   * Whether a scheme is one of K's pages: `cursor`, the request only its next-cursor parameter, the
   * response only the top-level items and the next cursor, on the page or in a top-level struct
   * field that holds nothing else.
   */
  private isCursorForm({
    kind,
    requestProperties,
    responseProperties,
  }: IPaginationSchemeModel): boolean {
    return (
      kind === PaginationKind.cursor &&
      this.listPurposes(requestProperties) === 'next_cursor_param' &&
      this.listPurposes(responseProperties) === 'items,next_cursor_field' &&
      responseProperties.every(({ isItemField }) => !isItemField) &&
      this.isCursorPlacementWritten(responseProperties)
    );
  }

  /**
   * Whether the items are top level and the next cursor sits on the page, the only other field, or
   * in a top-level struct field that holds nothing else.
   */
  private isCursorPlacementWritten(
    responseProperties: readonly IPaginationPropertyModel[],
  ): boolean {
    const placement = responseProperties
      .map(({ path, paginationPurpose }) => `${paginationPurpose ?? 'holder'}:${path.join('.')}`)
      .sort()
      .join(',');
    return topLevelCursorPlacement.test(placement) || nestedCursorPlacement.test(placement);
  }

  /** L's page, which `isCursorIdForm` admitted. */
  private resolveCursorIdPage(
    scheme: IPaginationSchemeModel,
    context: IGoTypeContext,
  ): IGoV1PageScheme {
    const { responseProperties } = scheme;
    return {
      ...this.toPageBase(scheme, context),
      hasNextFieldName: this.toPurposeFieldName(responseProperties, 'has_next_page', context),
      itemCursorFieldName: this.toPurposeFieldName(responseProperties, 'cursor_item_id', context),
      nextCursorSelector: null,
      cursorStruct: null,
    };
  }

  /**
   * One of K's pages, which `isCursorForm` admitted: the next cursor on the page
   * (K:pagination.go:255-262@4b86a0d), or in a struct field the page holds, typed
   * `<Page><Field>` (K:pagination.go:13-16, 34-37@4b86a0d).
   */
  private resolveCursorPage(
    scheme: IPaginationSchemeModel,
    context: IGoTypeContext,
  ): IGoV1PageScheme {
    const next = this.findPurpose(scheme.responseProperties, 'next_cursor_field');
    const [holderWireName = '', cursorWireName] = next?.path ?? [];
    const base = this.toPageBase(scheme, context);
    const holderFieldName = this.v1TypeService.toFieldName(holderWireName, context);
    const cursorStruct =
      next === undefined || cursorWireName === undefined
        ? null
        : { typeName: `${base.typeName}${holderFieldName}`, fields: [this.toField(next, context)] };
    return {
      ...base,
      fields: base.fields.map((field) =>
        cursorStruct !== null && field.wireName === holderWireName
          ? { ...field, goType: cursorStruct.typeName }
          : field,
      ),
      hasNextFieldName: null,
      itemCursorFieldName: null,
      nextCursorSelector:
        cursorWireName === undefined
          ? holderFieldName
          : `${holderFieldName}.${this.v1TypeService.toFieldName(cursorWireName, context)}`,
      cursorStruct,
    };
  }

  /** The page's name, its top-level fields, its items field and its next-cursor parameter. */
  private toPageBase(
    scheme: IPaginationSchemeModel,
    context: IGoTypeContext,
  ): Pick<IGoV1PageScheme, 'typeName' | 'fields' | 'itemsFieldName' | 'nextParamName'> {
    const pageFields = scheme.responseProperties.filter(
      ({ path, isItemField }) => path.length === 1 && !isItemField,
    );
    return {
      typeName: this.goNamingService.toExportedName(scheme.name, context.namingContext),
      fields: pageFields.map((property) => this.toField(property, context)),
      itemsFieldName: this.toPurposeFieldName(scheme.responseProperties, 'items', context),
      nextParamName: scheme.requestProperties[0]?.wireName ?? '',
    };
  }

  /** The Go field name of the property of one purpose, which the form check found. */
  private toPurposeFieldName(
    properties: readonly IPaginationPropertyModel[],
    purpose: string,
    context: IGoTypeContext,
  ): string {
    const property = this.findPurpose(properties, purpose);
    return property === undefined ? '' : this.toFieldName(property, context);
  }

  /** A page field: the items are `[]T`, a struct holder is typed by its resolver, the rest by purpose. */
  private toField(property: IPaginationPropertyModel, context: IGoTypeContext): IGoV1PageField {
    const primitive = purposePrimitives.get(property.paginationPurpose ?? '');
    return {
      wireName: property.wireName,
      fieldName: this.toFieldName(property, context),
      goType:
        property.paginationPurpose === 'items'
          ? '[]T'
          : primitive === undefined
            ? ''
            : (goPrimitiveTypes.get(primitive) ?? ''),
      isNullable: property.type.isNullable,
      isRequired: property.isRequired,
    };
  }

  /** A pagination property's Go field name, as v1 names a struct field. */
  private toFieldName(property: IPaginationPropertyModel, context: IGoTypeContext): string {
    return this.v1TypeService.toFieldName(property.wireName, context);
  }

  /**
   * Whether a property has the type its purpose needs: an array of items, a string cursor, a
   * boolean `has_next_page`; a struct holder or any other field is checked by its form.
   */
  private hasWrittenType({ paginationPurpose, type }: IPaginationPropertyModel): boolean {
    if (paginationPurpose === 'items') {
      return type.kind === TypeReferenceKind.array;
    }
    const primitive = purposePrimitives.get(paginationPurpose ?? '');
    return (
      primitive === undefined ||
      (type.kind === TypeReferenceKind.primitive &&
        type.primitive === primitive &&
        type.format === null)
    );
  }

  /** The purposes of some properties, sorted and joined, each property without one left out. */
  private listPurposes(properties: readonly IPaginationPropertyModel[]): string {
    return properties
      .flatMap(({ paginationPurpose }) => (paginationPurpose === null ? [] : [paginationPurpose]))
      .sort()
      .join(',');
  }

  /** The property of one purpose. */
  private findPurpose(
    properties: readonly IPaginationPropertyModel[],
    purpose: string,
  ): IPaginationPropertyModel | undefined {
    return properties.find(({ paginationPurpose }) => paginationPurpose === purpose);
  }
}
