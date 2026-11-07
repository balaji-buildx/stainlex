import type { ILicenseModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { apache2LicenseText } from '../constants/apache-2-license-text.constant.js';
import {
  mitLicenseHolderToken,
  mitLicenseTemplate,
} from '../constants/mit-license-text.constant.js';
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
  it('license MIT writes the MIT text to LICENSE, held by organization.name with no year (OD-50)', () => {
    const file = buildWith({ name: 'MIT', contents: null, extension: '' });

    expect(file.path).toBe('LICENSE');
    expect(
      file.content.startsWith(
        'MIT License\n\nCopyright (c) acme\n\nPermission is hereby granted, free of charge',
      ),
    ).toBe(true);
    expect(file.content).toBe(mitLicenseTemplate.replace(mitLicenseHolderToken, 'acme'));
    expect(file.content).not.toMatch(/<year>|<copyright holders>|\{\{|\b(19|20)\d\d\b/);
  });

  it('writes an organization name literally, even one holding replacement patterns', () => {
    const file = new LicenseFileService().build({
      ...model,
      organizationName: 'Acme $& Corp',
      client: { ...model.client, license: { name: 'MIT', contents: null, extension: '' } },
    });

    expect(file.content).toContain('\nCopyright (c) Acme $& Corp\n');
    expect(file.content).not.toContain(mitLicenseHolderToken);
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
