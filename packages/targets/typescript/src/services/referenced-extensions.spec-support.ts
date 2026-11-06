import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IPropertyModel, ISdkModel } from '@stainlex/sdk-model';

/**
 * The referenced-extensions fixture (skip and deprecation on `$ref`'d components, `allOf` entries
 * and parameter schemas, M2a task 9). Each spec loads it through its own pipeline, because a
 * target's non-spec files import only the SDK model and the writer kit.
 */
const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/referenced-extensions/', import.meta.url),
);

/** The fixture's spec. */
export const referencedExtensionsSpecPath = join(fixtureDirectory, 'openapi.yml');

/** The fixture's config. */
export const referencedExtensionsConfigPath = join(fixtureDirectory, 'stainless.yml');

/**
 * Finds one property of the fixture's `Widget` model.
 *
 * @param model - the SDK model.
 * @param wireName - the property's name.
 * @returns the property, or `undefined` when the model has none of that name.
 */
export function findWidgetProperty(model: ISdkModel, wireName: string): IPropertyModel | undefined {
  return model.models
    .find(({ name }) => name === 'Widget')
    ?.properties.find((property) => property.wireName === wireName);
}
