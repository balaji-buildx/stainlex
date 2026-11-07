/**
 * The SDK-wide settings of its generated tests (F35, M2c task 121).
 *
 * @remarks
 * `ITestSettingsModel` and `isMockTestDisabled` are unconfirmed names (task 121 brief, "names to
 * confirm").
 */
export interface ITestSettingsModel {
  /**
   * `true` writes every test that calls the mock server (`tests/api-resources/**`) as skipped, and
   * never a client-core unit test (TS-8): `settings.disable_mock_tests`, or its deprecated spelling
   * `settings.disable_tests`, which config validation copies onto it with `Config/Deprecated`
   * (TS-7). `false` when neither is set.
   */
  isMockTestDisabled: boolean;
}
