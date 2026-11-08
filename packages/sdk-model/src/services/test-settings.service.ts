import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ITestSettingsModel } from '../interfaces/i-test-settings-model.js';

/**
 * Reads the SDK-wide settings of the generated tests (F35, M2c task 121): whether the mock-server
 * tests are skipped, and which mock server they run against.
 *
 * @remarks
 * `organization.upload_spec` is read by nobody: the spec is bundled into every SDK as
 * `scripts/mock-spec.json` whatever its value, so CI can run the mock tests from a fresh clone
 * without fetching anything (TS-12, P8).
 */
export class TestSettingsService {
  /**
   * @param keyPathService - locates `settings.mock_server`, for its finding's position.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Builds the test settings, and notes the mock server stainlex runs in place of the one the config
   * names.
   *
   * @param context - the validated config, its document and the collector.
   * @returns the settings; mock tests are on unless `settings.disable_mock_tests` is `true`.
   * @remarks
   * `settings.mock_server` accepts only `steady`, which Stainless's scripts ran as `@stdy/cli`.
   * Stainlex runs upstream Prism behind `scripts/mock` instead (D11), so the key raises
   * `Config/MockServerSubstituted` (Note). The deprecated `settings.disable_tests` needs no reading
   * here: config validation has already copied it onto `disable_mock_tests` (TS-7).
   */
  buildTestSettings(context: IModelDeclarationContext): ITestSettingsModel {
    const settings = context.config.settings;
    if (settings?.mock_server !== undefined) {
      context.collector.add({
        code: 'Config/MockServerSubstituted',
        severity: DiagnosticSeverity.note,
        message: `settings.mock_server: ${settings.mock_server} runs upstream Prism instead, behind scripts/mock.`,
        location: this.keyPathService.locateConfigKey(context.configDocument, [
          'settings',
          'mock_server',
        ]),
        target: null,
        fix: null,
      });
    }
    return { isMockTestDisabled: settings?.disable_mock_tests === true };
  }
}
