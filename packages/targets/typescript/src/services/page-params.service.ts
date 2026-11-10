import type { IMethodModel, ISdkModel } from '@stainlex/sdk-model';

import { findSpreadBodyUnion } from '../constants/params-argument.constant.js';
import type { IPageParamsBase } from '../interfaces/i-page-params-base.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Decides which page params interface a paginated method's params type extends (F13), in the
 * reference SDK's shape: `ModelListParams extends PageParams` (`@anthropic-ai/sdk@0.85.0`
 * `resources/models.ts`), `SkillListParams extends PageCursorParams`. The params type then leaves
 * out the fields the interface declares, which it inherits.
 *
 * @remarks
 * The interface is the `<Scheme>Params` `PaginationFileService` writes from the scheme's top-level
 * request fields; a scheme with none has no interface, so its methods' params extend nothing. That
 * Stainless drops the inherited fields from the params type is read from the reference SDK, not
 * from the wiki (UNCONFIRMED beyond it).
 */
export class PageParamsService {
  /**
   * @param typeScriptNamingService - names the scheme's page class.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Finds the page params a method's params type extends.
   *
   * @param method - a method, paginated or not.
   * @param model - the SDK model, whose schemes and casing apply.
   * @returns the interface and the fields it holds, or `null` when the method is not paginated,
   *   its scheme declares no top-level request field, or its params type is a spread body's union,
   *   which no interface can extend.
   */
  resolvePageParamsBase(method: IMethodModel, model: ISdkModel): IPageParamsBase | null {
    const { pagination } = method;
    const scheme = model.paginationSchemes.find(({ name }) => name === pagination?.schemeName);
    const wireNames = (scheme?.requestProperties ?? [])
      .filter(({ path, isItemField }) => path.length === 1 && !isItemField)
      .map(({ wireName }) => wireName);
    if (scheme === undefined || wireNames.length === 0 || findSpreadBodyUnion(method) !== null) {
      return null;
    }
    const className = this.typeScriptNamingService.toPascalCase(scheme.name, model.casing);
    return { typeName: `${className}Params`, location: scheme.paramLocation, wireNames };
  }

  /**
   * Names the page params interfaces a file's params types extend, so the file imports them.
   *
   * @param methods - the methods whose params types the file declares.
   * @param model - the SDK model.
   * @returns the interface names, each once, in method order.
   */
  listPageParamsNames(methods: readonly IMethodModel[], model: ISdkModel): string[] {
    const names = methods.flatMap((method) => {
      const base = this.resolvePageParamsBase(method, model);
      return base === null || method.paramsTypeName === null ? [] : [base.typeName];
    });
    return [...new Set(names)];
  }
}
