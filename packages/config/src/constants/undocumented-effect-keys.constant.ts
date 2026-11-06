/**
 * Documented `stainless.yml` keys whose effect Stainless never documented (D22).
 *
 * @remarks
 * Until stainlex honours one of these, it raises a `Config/NotYetHonoured` **Warning** rather than
 * an Error, and the build continues: nothing says the key changes output, and the output-parity
 * check surfaces it if it does. Same pattern syntax as the key-ownership constant.
 *
 * `resources.*.standalone_api` left this list when M1a task 16 honoured it (F7: it drops the
 * resource and its ancestors from inferred type names), and `settings.suggest_all_potential_models`
 * when M1b task 36 honoured it (F7, erratum 36-R2), and `settings.require_websocket_dependencies` when M2b
 * task 75 honoured it (F14, MB-6).
 *
 * D22's prose shortens one key to `streaming.synthesize_event_and_data_properties`. The wiki owns it
 * only under a method (F14), so it is listed here by that documented path.
 */
export const undocumentedEffectKeys: readonly string[] = [
  'client_settings.response_headers',
  'resources.*.methods.*.streaming.synthesize_event_and_data_properties',
  'resources.*.custom',
];
