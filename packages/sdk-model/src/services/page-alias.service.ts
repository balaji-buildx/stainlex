import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodPaginationModel } from '../interfaces/i-method-pagination-model.js';
import type { IPaginationDeclaration } from '../interfaces/i-pagination-declaration.js';
import type { IPaginationScope } from '../interfaces/i-pagination-scope.js';
import type { ModelNamingService } from './model-naming.service.js';

/**
 * Decides whether a paginated method gets a page alias, such as `CardsPage` for `CursorPage<Card>`
 * (F13), and builds the method's page.
 *
 * @remarks
 * - The alias is written when the item is a declared model and the alias name is free.
 * - A name a declared model or an inferred type already has is `Model/GeneratedNameClash` (Error,
 *   UNCONFIRMED trigger) at the method, and the method has no alias.
 * - One alias name stands for one scheme in a resource's file: the first scheme to claim `CardsPage`
 *   keeps it, and a method of that file paged by another scheme of the same item has no alias, with
 *   `Name/Collision` (Warning; UNCONFIRMED: the observed SDKs have one scheme per item). Another
 *   resource's file is a separate claim.
 */
export class PageAliasService {
  /**
   * @param modelNamingService - names the alias.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Builds the page of the scheme that won a method, deciding its alias.
   *
   * @param choice - the winning scheme and the item type.
   * @param resourceTokens - the method's resource key path, which is its file.
   * @param declaration - where the method's findings are located.
   * @param scope - the build's context and the alias claims so far.
   * @returns the method's page.
   */
  buildPagination(
    choice: Pick<IMethodPaginationModel, 'schemeName' | 'itemType'>,
    resourceTokens: readonly string[],
    declaration: IPaginationDeclaration,
    scope: IPaginationScope,
  ): IMethodPaginationModel {
    const { schemeName, itemType } = choice;
    const { context } = scope;
    if (itemType.kind !== TypeReferenceKind.model) {
      return { schemeName, itemType, hasPageAlias: false };
    }
    const aliasName = this.modelNamingService.resolvePageAliasName(itemType.name, context.casing);
    if (context.declaredModelNames.has(aliasName) || context.claimedTypeNames.has(aliasName)) {
      context.collector.add({
        code: 'Model/GeneratedNameClash',
        severity: DiagnosticSeverity.error,
        message: `The page alias of this method is named ${aliasName}, which a declared model or an inferred type already is, so it is not written.`,
        location: declaration.methodLocation,
        target: null,
        fix: 'Rename the model or the type that has the name.',
      });
      return { schemeName, itemType, hasPageAlias: false };
    }
    const claimKey = `${resourceTokens.join('.')}
${aliasName}`;
    const claimant = scope.pageAliasSchemes.get(claimKey) ?? schemeName;
    scope.pageAliasSchemes.set(claimKey, claimant);
    if (claimant !== schemeName) {
      context.collector.add({
        code: 'Name/Collision',
        severity: DiagnosticSeverity.warning,
        message: `The page alias ${aliasName} already stands for the ${claimant} scheme in this resource's file, so this method, paged by ${schemeName}, has no alias and returns its page class.`,
        location: declaration.methodLocation,
        target: null,
        fix: 'Page the resource by one scheme.',
      });
    }
    return { schemeName, itemType, hasPageAlias: claimant === schemeName };
  }
}
