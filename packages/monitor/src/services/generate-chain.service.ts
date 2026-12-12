import {
  TypeReferenceKind,
  type IMethodModel,
  type IPaginationPropertyModel,
  type ISdkModel,
} from '@stainlex/sdk-model';

import { generatedItemIdField } from '../constants/monitor-generate.constant.js';
import { ExtractionSource } from '../enums/extraction-source.enum.js';
import type { IMonitorExtractionConfig } from '../interfaces/i-monitor-extraction-config.js';

/** A wire name the JSONPath subset can write after a dot. */
const dottedNamePattern = /^[A-Za-z0-9_-]+$/;

/** A wire name the JSONPath subset can write in single quotes. */
const quotableNamePattern = /^[^'\\]*$/;

/**
 * Finds where a `list` step can read an id for the `retrieve` that follows it (F48, design §12).
 */
export class GenerateChainService {
  /**
   * Builds the extraction that stores the first listed item's id.
   *
   * @param model - the SDK model, which holds the pagination schemes and the item models.
   * @param list - the paginated `list` method.
   * @param variable - the variable that receives the id.
   * @returns the extraction, or `null` when the method is not paginated, its scheme names no items path, or its item
   *   is not a declared model with an `id` field: nothing then says where the id is.
   */
  buildExtraction(
    model: ISdkModel,
    list: IMethodModel,
    variable: string,
  ): IMonitorExtractionConfig | null {
    const { pagination } = list;
    if (pagination?.itemType.kind !== TypeReferenceKind.model) {
      return null;
    }
    const itemName = pagination.itemType.name;
    const scheme = model.paginationSchemes.find(({ name }) => name === pagination.schemeName);
    const items = scheme?.responseProperties.find(
      ({ paginationPurpose, isItemField }) => paginationPurpose === 'items' && !isItemField,
    );
    const itemModel = model.models.find(({ name }) => name === itemName);
    const hasIdField = itemModel?.properties.some(
      ({ wireName }) => wireName === generatedItemIdField,
    );
    const itemsPath = items === undefined ? null : this.toJsonPath(items);
    if (itemsPath === null || hasIdField !== true) {
      return null;
    }
    return {
      from: ExtractionSource.json,
      path: `${itemsPath}[0].${generatedItemIdField}`,
      as: variable,
    };
  }

  /**
   * @param items - the scheme's `items` field.
   * @returns the JSONPath of the item array in the response body, or `null` when a name falls outside the subset.
   */
  private toJsonPath(items: IPaginationPropertyModel): string | null {
    if (items.isTopLevelArray) {
      return '$';
    }
    if (!items.path.every((name) => quotableNamePattern.test(name))) {
      return null;
    }
    return items.path.reduce(
      (path, name) => (dottedNamePattern.test(name) ? `${path}.${name}` : `${path}['${name}']`),
      '$',
    );
  }
}
