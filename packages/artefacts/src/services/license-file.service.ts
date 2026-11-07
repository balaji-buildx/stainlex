import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { apache2LicenseText } from '../constants/apache-2-license-text.constant.js';
import {
  mitLicenseHolderToken,
  mitLicenseTemplate,
} from '../constants/mit-license-text.constant.js';

/** The licence file's name before any extension. */
const licenseFileName = 'LICENSE';

/** The built-in licence that has a text of its own; every other built-in name is Apache-2.0. */
const mitLicenseName = 'MIT';

/**
 * Writes the SDK's `LICENSE` from `settings.license` (F34).
 */
export class LicenseFileService {
  /**
   * Builds the licence file.
   *
   * @param model - the SDK model, whose `client.license` is `settings.license` with Apache-2.0 as
   *   the default.
   * @returns `LICENSE` holding the published text of `MIT`, held by `organization.name` with no year
   *   (OD-50), or `Apache-2.0`; for a custom licence,
   *   `LICENSE<extension>` holding its `contents`.
   * @remarks
   * A custom extension written without its dot (`md`) is given one, so the file is `LICENSE.md`,
   * never `LICENSEmd`. Stainless's own handling is UNCONFIRMED. The text ends with one newline.
   */
  build(model: ISdkModel): IOutputFile {
    const { name, contents, extension } = model.client.license;
    if (contents === null) {
      return {
        path: licenseFileName,
        content:
          name === mitLicenseName
            ? mitLicenseTemplate.split(mitLicenseHolderToken).join(model.organizationName)
            : apache2LicenseText,
      };
    }
    const dottedExtension =
      extension === '' || extension.startsWith('.') ? extension : `.${extension}`;
    return {
      path: `${licenseFileName}${dottedExtension}`,
      content: contents.endsWith('\n') ? contents : `${contents}\n`,
    };
  }
}
