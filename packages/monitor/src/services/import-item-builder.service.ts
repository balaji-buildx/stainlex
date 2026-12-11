import { ImportConversion } from '../enums/import-conversion.enum.js';
import type { IImportItem } from '../interfaces/i-import-item.js';
import type { IImportSite } from '../interfaces/i-import-site.js';

/** Builds the `IImportItem`s and sites the Runscope mappers share. */
export class ImportItemBuilderService {
  /**
   * Narrows a site to a key or index inside its value.
   *
   * @param site - the enclosing site.
   * @param segments - object keys or array indexes; RFC 6901 escaping is applied.
   * @returns the site one level down, same test and step.
   */
  child(site: IImportSite, ...segments: Array<string | number>): IImportSite {
    const suffix = segments
      .map((segment) => `/${String(segment).replaceAll('~', '~0').replaceAll('/', '~1')}`)
      .join('');
    return { ...site, sourcePath: `${site.sourcePath}${suffix}` };
  }

  /**
   * An item for a value that converted with no change in behaviour.
   *
   * @param site - where the value is.
   * @param reason - what it became.
   * @param action - what to do by hand; set for a value resting on an UNCONFIRMED name.
   * @returns the item.
   */
  exact(site: IImportSite, reason: string, action: string | null = null): IImportItem {
    return this.build(site, ImportConversion.exact, reason, action);
  }

  /**
   * An item for a value that converted and differs.
   *
   * @param site - where the value is.
   * @param reason - what differs.
   * @param action - what to do by hand, if anything.
   * @returns the item.
   */
  withChanges(site: IImportSite, reason: string, action: string | null = null): IImportItem {
    return this.build(site, ImportConversion.withChanges, reason, action);
  }

  /**
   * An item for a value that is not converted.
   *
   * @param site - where the value is.
   * @param reason - what was found, with the value's name or type, never a secret.
   * @param action - what to do by hand.
   * @returns the item.
   */
  manual(site: IImportSite, reason: string, action: string): IImportItem {
    return this.build(site, ImportConversion.manual, reason, action);
  }

  /**
   * Whether any item is `manual`.
   *
   * @param items - the items to look through.
   * @returns `true` when one is not converted.
   */
  hasManual(items: readonly IImportItem[]): boolean {
    return items.some((item) => item.conversion === ImportConversion.manual);
  }

  private build(
    site: IImportSite,
    conversion: ImportConversion,
    reason: string,
    action: string | null,
  ): IImportItem {
    return {
      testName: site.testName,
      stepIndex: site.stepIndex,
      sourcePath: site.sourcePath,
      conversion,
      reason,
      action,
    };
  }
}
