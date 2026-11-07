import type { ILicenseModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { apache2LicenseText } from '../constants/apache-2-license-text.constant.js';
import { mitLicenseText } from '../constants/mit-license-text.constant.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { LicenseFileService } from './license-file.service.js';

const { model } = await loadAcmeFixture();

/**
 * Builds the licence file of the acme model with another licence.
 *
 * @param license - the licence the model declares.
 */
function buildWith(license: ILicenseModel): ReturnType<LicenseFileService['build']> {
  return new LicenseFileService().build({ ...model, client: { ...model.client, license } });
}

describe('LicenseFileService', () => {
  it('license MIT writes the MIT text to LICENSE', () => {
    const file = buildWith({ name: 'MIT', contents: null, extension: '' });

    expect(file).toEqual({ path: 'LICENSE', content: mitLicenseText });
    expect(file.content).toContain('Permission is hereby granted, free of charge');
  });

  it('no settings.license writes the Apache-2.0 text to LICENSE', () => {
    expect(new LicenseFileService().build(model)).toEqual({
      path: 'LICENSE',
      content: apache2LicenseText,
    });
    expect(apache2LicenseText).toContain('Apache License\n                           Version 2.0');
  });

  it('a custom licence writes its contents to LICENSE<extension>', () => {
    expect(
      buildWith({ name: 'BUSL-1.1', contents: 'Business Source License text\n', extension: '.md' }),
    ).toEqual({ path: 'LICENSE.md', content: 'Business Source License text\n' });
  });

  it('a custom extension written without its dot still names LICENSE.<extension>, and the text ends with a newline', () => {
    expect(buildWith({ name: 'Custom', contents: 'Terms', extension: 'txt' })).toEqual({
      path: 'LICENSE.txt',
      content: 'Terms\n',
    });
  });
});
