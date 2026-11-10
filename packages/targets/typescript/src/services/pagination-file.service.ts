import type {
  IPaginationPropertyModel,
  IPaginationSchemeModel,
  ISdkModel,
} from '@stainlex/sdk-model';

import { paginationFilePath } from '../constants/resource-file-paths.constant.js';
import { clientBaseClassPrefix } from '../constants/runtime-placeholders.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { PageFieldService } from './page-field.service.js';
import type { PageNavigationService } from './page-navigation.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The purpose of the field that sets how many items one page holds. */
const maxPerPagePurpose = 'max_per_page';

/** The doc line the `max_per_page` field gets before its description (F13). */
const maxPerPageDoc = 'The most items one page can hold.';

/**
 * Writes the SDK's page classes (F13): `src/pagination.ts`, one class per pagination scheme, in the
 * reference SDK's shape (`@anthropic-ai/sdk@0.85.0` `core/pagination.ts`, grade A), after
 * `export * from './core/pagination'`, so `<pkg>/pagination` offers the classes and the machinery
 * as the reference's does (ruling T43-b).
 *
 * @remarks
 * Each scheme `cursor_page` gives `CursorPageResponse<Item>` (the page body's fields),
 * `CursorPageParams` (the request fields) and `class CursorPage<Item> extends AbstractPage<Item>`,
 * named for the PascalCased scheme name (research row 15, knock-node, grade A). The class reads its
 * fields in its constructor, a header field from the response, returns its items from
 * `getPaginatedItems()`, overrides `hasNextPage()` only for `continue_on_empty_items`, and forms the
 * next request, `has_next_page` included, through `PageNavigationService`.
 */
export class PaginationFileService {
  /**
   * @param typeScriptNamingService - names the classes.
   * @param pageFieldService - types and reads each field.
   * @param pageNavigationService - writes `nextPageRequestOptions()`.
   * @param sourceFileRendererService - describes the import statements.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly pageFieldService: PageFieldService,
    private readonly pageNavigationService: PageNavigationService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /**
   * Names a scheme's page class.
   *
   * @param schemeName - the scheme's config name, for example `cursor_id_page`.
   * @param model - the SDK model, whose casing applies.
   * @returns the class name: `CursorIDPage`.
   */
  toClassName(schemeName: string, model: ISdkModel): string {
    return this.typeScriptNamingService.toPascalCase(schemeName, model.casing);
  }

  /**
   * Builds `src/pagination.ts`.
   *
   * @param model - the SDK model.
   * @returns the file, or `null` when the SDK has no pagination scheme.
   */
  buildPagesFile(model: ISdkModel): ITypeScriptSourceFile | null {
    if (model.paginationSchemes.length === 0) {
      return null;
    }
    const renderer = this.sourceFileRendererService;
    return {
      path: paginationFilePath,
      imports: [
        { ...renderer.buildNamedImport('./core/pagination', []), isReExport: true },
        renderer.buildNamedImport('./core/pagination', ['AbstractPage', 'type PageRequestOptions']),
        {
          ...renderer.buildNamedImport('./internal/request-options', ['FinalRequestOptions']),
          isTypeOnly: true,
        },
        {
          ...renderer.buildNamedImport('./client', [
            `${clientBaseClassPrefix}${model.client.className}`,
          ]),
          isTypeOnly: true,
        },
      ],
      declarations: [
        ...this.pageFieldService.buildHelperDeclarations(model.paginationSchemes),
        ...model.paginationSchemes.flatMap((scheme) => this.buildSchemeDeclarations(scheme, model)),
      ],
    };
  }

  /** Declares one scheme's response and params interfaces and its page class. */
  private buildSchemeDeclarations(
    scheme: IPaginationSchemeModel,
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    const className = this.toClassName(scheme.name, model);
    const pageFields = this.listTopFields(scheme.responseProperties);
    const bodyFields = pageFields.filter(({ fromHeader }) => fromHeader === null);
    const isTopLevelArray = pageFields.some(({ isTopLevelArray: isTop }) => isTop);
    const responseName = `${className}Response<Item>`;
    const requestFields = this.listTopFields(scheme.requestProperties);
    return [
      ...(isTopLevelArray
        ? []
        : [
            this.buildInterface(responseName, bodyFields, scheme.description, (field) =>
              this.pageFieldService.isFieldNullable(field),
            ),
          ]),
      ...(requestFields.length === 0
        ? []
        : [
            this.buildInterface(
              `${className}Params`,
              requestFields,
              null,
              (field) => field.type.isNullable,
            ),
          ]),
      {
        kind: TypeScriptDeclarationKind.class,
        name: `${className}<Item${this.pageFieldService.renderItemConstraint(scheme)}>`,
        isExported: true,
        docComment: scheme.description,
        heritage: `AbstractPage<Item>${isTopLevelArray ? '' : ` implements ${responseName}`}`,
        members: [
          ...pageFields.map((field) => ({
            docComment:
              field.paginationPurpose === maxPerPagePurpose ? this.buildFieldDoc(field) : null,
            code: `${this.typeScriptNamingService.toPropertyKey(field.wireName)}: ${this.pageFieldService.renderFieldType(field, this.pageFieldService.isFieldNullable(field))};`,
          })),
          this.buildConstructor(pageFields, isTopLevelArray ? 'Array<Item>' : responseName, model),
          ...this.buildItemsMembers(scheme),
          this.pageNavigationService.buildNextPageMember(scheme),
        ],
        initializer: null,
      },
    ];
  }

  /**
   * Declares the interface of a page body's top-level fields or of a request's.
   *
   * @param name - the interface's name.
   * @param fields - its fields.
   * @param docComment - its doc comment, or `null`.
   * @param isNullable - whether a field takes `| null`: for a request, when its fragment is nullable;
   *   for a page body, as the page class holds it (`PageFieldService.isFieldNullable`), which the
   *   class implements, so a required, non-nullable field is its type alone (OM-13 amendment; before
   *   it, every response field was written nullable).
   * @returns the interface declaration.
   */
  private buildInterface(
    name: string,
    fields: readonly IPaginationPropertyModel[],
    docComment: string | null,
    isNullable: (field: IPaginationPropertyModel) => boolean,
  ): ITypeScriptDeclaration {
    return {
      kind: TypeScriptDeclarationKind.interface,
      name,
      isExported: true,
      docComment,
      heritage: null,
      members: fields.map((field) => ({
        docComment: this.buildFieldDoc(field),
        code: `${this.typeScriptNamingService.toPropertyKey(field.wireName)}${this.pageFieldService.isDeclaredRequired(field) ? '' : '?'}: ${this.pageFieldService.renderFieldType(field, isNullable(field))};`,
      })),
      initializer: null,
    };
  }

  /**
   * Writes the constructor, which reads each field from the body or the response's headers. It
   * takes the body as `unknown`, as `AbstractPage` does, so the class fits `PageConstructor`, whose
   * parameters a constructor type checks strictly; the reference SDK types it as its response
   * interface and widens the constructor type with `any` instead.
   */
  private buildConstructor(
    fields: readonly IPaginationPropertyModel[],
    bodyType: string,
    model: ISdkModel,
  ): ITypeScriptMember {
    return {
      docComment: null,
      code: [
        `constructor(client: ${clientBaseClassPrefix}${model.client.className}, response: Response, body: unknown, options: FinalRequestOptions) {`,
        'super(client, response, body, options);',
        `const page = body as ${bodyType};`,
        '',
        ...fields.map(
          (field) =>
            `${this.pageNavigationService.renderAccess('this', [field.wireName])} = ${this.pageFieldService.renderFieldRead(field)};`,
        ),
        '}',
      ].join('\n'),
    };
  }

  /**
   * Writes `getPaginatedItems()`, and, under `continue_on_empty_items`, a `hasNextPage()` that an
   * empty page does not stop.
   */
  private buildItemsMembers(scheme: IPaginationSchemeModel): ITypeScriptMember[] {
    const items = scheme.responseProperties.find(
      ({ paginationPurpose }) => paginationPurpose === 'items',
    );
    const itemsAccess = this.pageNavigationService.renderAccess('this', items?.path ?? []);
    return [
      { docComment: null, code: `getPaginatedItems(): Item[] {\nreturn ${itemsAccess} ?? [];\n}` },
      ...(scheme.continuesOnEmptyItems
        ? [
            {
              docComment: null,
              code: 'override hasNextPage(): boolean {\nreturn this.nextPageRequestOptions() !== null;\n}',
            },
          ]
        : []),
    ];
  }

  /**
   * Writes a field's doc: its description, and for the `max_per_page` field the line
   * {@link maxPerPageDoc} before it. What the purpose does at runtime is UNCONFIRMED (F13).
   */
  private buildFieldDoc(field: IPaginationPropertyModel): string | null {
    if (field.paginationPurpose !== maxPerPagePurpose) {
      return field.description;
    }
    return field.description === null
      ? maxPerPageDoc
      : `${maxPerPageDoc}

${field.description}`;
  }

  /** Lists the fields at the top of the body or the request, not those nested or on the item. */
  private listTopFields(fields: readonly IPaginationPropertyModel[]): IPaginationPropertyModel[] {
    return fields.filter(({ path, isItemField }) => path.length === 1 && !isItemField);
  }
}
