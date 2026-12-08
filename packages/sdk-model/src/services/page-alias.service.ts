import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { toRootNestedName } from '../constants/root-nested-name.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodPaginationModel } from '../interfaces/i-method-pagination-model.js';
import type { IPaginationDeclaration } from '../interfaces/i-pagination-declaration.js';
import type { IPaginationScope } from '../interfaces/i-pagination-scope.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { NestedTypeNamingService } from './nested-type-naming.service.js';

/**
 * Decides whether a paginated method gets a page alias, such as `CardsPage` for `Page<Card>` or
 * `CardsCursorPage` for `CursorPage<Card>` (F13), and builds the method's page.
 *
 * @remarks
 * - The alias is written when the item has a name and the alias name is free. An item is a declared
 *   model, or an inline object, which takes the method's inferred response name (`SkillListResponse`)
 *   in place of the list body, as the reference SDKs name it (R4; AN `beta/skills/skills.ts:132`).
 * - A name a declared model or a shared type already has, or an inferred method type in one of the
 *   method's two resource families (`ModelNamingService.resolveTypeNameFamilies`, M5c), is
 *   `Model/GeneratedNameClash` (Error, UNCONFIRMED trigger) at the method, and the method has no
 *   alias.
 */
export class PageAliasService {
  /**
   * @param modelNamingService - names the alias.
   * @param nestedTypeNamingService - renames the types nested in an inline item under its new name.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly nestedTypeNamingService: NestedTypeNamingService,
  ) {}

  /**
   * Builds the page of the scheme that won a method, deciding its alias.
   *
   * @param choice - the winning scheme and the item type.
   * @param responseTypeName - the method's inferred response name, which an inline item takes.
   * @param declaration - where the method's findings are located, and its resource key path,
   *   whose families the alias name is checked in.
   * @param scope - the build's context.
   * @returns the method's page.
   */
  buildPagination(
    choice: Pick<IMethodPaginationModel, 'schemeName' | 'itemType'>,
    responseTypeName: string | null,
    declaration: IPaginationDeclaration,
    scope: IPaginationScope,
  ): IMethodPaginationModel {
    const { schemeName } = choice;
    const { context } = scope;
    const { itemType, itemName } = this.nameItem(
      choice.itemType,
      responseTypeName,
      declaration,
      scope,
    );
    if (itemName === null) {
      return { schemeName, itemType, itemName, hasPageAlias: false };
    }
    const aliasName = this.modelNamingService.resolvePageAliasName(
      itemName,
      schemeName,
      context.casing,
    );
    const families = this.modelNamingService.resolveTypeNameFamilies(declaration.resourceTokens);
    if (
      context.declaredModelNames.has(aliasName) ||
      this.modelNamingService.isInferredTypeNameTaken(aliasName, families, context)
    ) {
      context.collector.add({
        code: 'Model/GeneratedNameClash',
        severity: DiagnosticSeverity.error,
        message: `The page alias of this method is named ${aliasName}, which a declared model or an inferred type already is, so it is not written.`,
        location: declaration.methodLocation,
        target: null,
        fix: 'Rename the model or the type that has the name.',
      });
      return { schemeName, itemType, itemName, hasPageAlias: false };
    }
    return { schemeName, itemType, itemName, hasPageAlias: true };
  }

  /**
   * Names a page's item: a declared model by its name; an inline object nested in the method's
   * response (the list body's `data`, or an array response's item) by the method's response name,
   * with the objects nested in it renamed under that name, so the item is declared in place of the
   * list body. Any other item has no name.
   *
   * @param itemType - the item type the scheme found in the method's response.
   * @param responseTypeName - the method's inferred response name, or `null` when it has none.
   * @param declaration - where the method's findings are located.
   * @param scope - the build's context.
   * @returns the item type, renamed when it is an inline item, and its name or `null`.
   */
  private nameItem(
    itemType: TypeReference,
    responseTypeName: string | null,
    declaration: IPaginationDeclaration,
    scope: IPaginationScope,
  ): Pick<IMethodPaginationModel, 'itemType' | 'itemName'> {
    if (itemType.kind === TypeReferenceKind.model) {
      return { itemType, itemName: itemType.name };
    }
    if (
      responseTypeName === null ||
      itemType.kind !== TypeReferenceKind.object ||
      itemType.nestedName?.parentNames[0] !== responseTypeName
    ) {
      return { itemType, itemName: null };
    }
    return {
      itemType: this.renameInlineItem(itemType, responseTypeName, declaration, scope),
      itemName: responseTypeName,
    };
  }

  /**
   * Gives an inline item the response name as its own, and renames its nested objects under it, so
   * they read `<Response>.<Property>` and not `<Response>.Data.<Property>`.
   *
   * @param item - the inline item, nested in the list body under the response name.
   * @param responseTypeName - the method's inferred response name, which becomes the item's name.
   * @param declaration - where the nested names are located.
   * @param scope - the build's context.
   * @returns the item, named and with its nested objects renamed.
   */
  private renameInlineItem(
    item: IObjectTypeReference,
    responseTypeName: string,
    declaration: IPaginationDeclaration,
    scope: IPaginationScope,
  ): IObjectTypeReference {
    const nestedScope = {
      ...this.nestedTypeNamingService.createNestedScope(
        responseTypeName,
        declaration.methodLocation,
        scope.context,
        false,
      ),
      // The first naming pass, under the list body, already reported every sibling collision.
      reportCollision: (): void => undefined,
    };
    return {
      ...item,
      nestedName: toRootNestedName(responseTypeName),
      properties: this.nestedTypeNamingService.nameNestedProperties(item.properties, nestedScope),
    };
  }
}
