/**
 * The unhonoured keys reported only when set off their documented default, with that default (M5b
 * task 460).
 *
 * @remarks
 * Set to its default, such a key leaves the SDK as it is with the key unset, which is what the
 * observed SDKs show, so nothing is ignored silently (P1); set off it, the key would change the
 * output, and `Config/NotYetHonoured` is raised as for any unhonoured key. M5 design §3.2 lists the
 * Go options whose effect is not stated exactly: of them, the config reference documents a default
 * only for these two (config-reference-targets.md, retrieved 2026-10-28). `subtle_union_naming` and
 * `remove_params_suffix` have none, so they report whenever set.
 */
export const documentedDefaultKeys: ReadonlyMap<string, boolean> = new Map([
  ['targets.go.options.union_property_getters', true],
  ['targets.go.options.path_param_encoding', true],
]);
