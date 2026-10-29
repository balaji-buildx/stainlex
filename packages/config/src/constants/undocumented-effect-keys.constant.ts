/**
 * Documented `stainless.yml` keys whose effect Stainless never documented (D22).
 *
 * @remarks
 * Until stainlex honours one of these, it raises a `Config/NotYetHonoured` **Warning** rather than
 * an Error, and the build continues: nothing says the key changes output, and the output-parity
 * check surfaces it if it does. Same pattern syntax as the key-ownership constant.
 *
 * `streaming.synthesize_event_and_data_properties` is D22's own spelling. The wiki documents the key
 * only under a method, as `resources.*.methods.*.streaming.synthesize_event_and_data_properties`,
 * so this entry matches nothing until the two are reconciled.
 */
export const undocumentedEffectKeys: readonly string[] = [
  'client_settings.response_headers',
  'streaming.synthesize_event_and_data_properties',
  'resources.*.custom',
  'resources.*.standalone_api',
  'settings.suggest_all_potential_models',
  'settings.require_websocket_dependencies',
];
