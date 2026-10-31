/**
 * The config keys M0 honours: every one of them changes the generated SDK exactly as Stainless's
 * does.
 *
 * @remarks
 * Ruling R2 of the M0 plan, in the key-ownership pattern syntax (`*` is one name in a user-defined
 * map, `[]` each sequence item). Where R2 says a key's *entries* are honoured, the entry pattern is
 * listed as well (`environments.*`, `resources.*.models.*`, `resources.*.methods.*`): that is the
 * shorthand form, a name mapped to a string. An entry written in object form still has its own keys
 * (`type`, `endpoint`…) reported, because M0 does not read them.
 *
 * The `diagnostics.ignored` keys are the F4 ignore rules, read by `DiagnosticIgnoreRuleService`.
 *
 * `settings.per_endpoint_security`, `settings.normalizer`, `prefer_title_over_refnames` and
 * `targets.typescript.options.package_manager` are the edition opt-out keys task 4 reads.
 * `settings.prefer_title_over_refnames` is the ambiguous placement of `prefer_title_over_refnames`,
 * read with `Migration/AmbiguousPlacement` (M1a task 15).
 *
 * The `openapi.transforms` keys are the F5 transform entries, applied by `SpecTransformService`.
 * `openapi.transformations` is their deprecated spelling, with the same child keys: validation
 * copies it under `transforms` when `transforms` is unset, so the same entries are applied
 * whichever spelling the file uses, and an unknown argument is reported under either.
 */
export const honouredKeys: readonly string[] = [
  'organization.name',
  'organization.docs',
  'organization.contact',
  'environments',
  'environments.*',
  'client_settings.opts.*.type',
  'client_settings.opts.*.read_env',
  'client_settings.opts.*.auth.security_scheme',
  'resources.*.models',
  'resources.*.models.*',
  'resources.*.methods',
  'resources.*.methods.*',
  'readme.example_requests.default.type',
  'readme.example_requests.default.endpoint',
  'readme.example_requests.default.params',
  'targets.typescript.package_name',
  'edition',
  'targets.*.edition',
  'settings.per_endpoint_security',
  'settings.normalizer',
  'prefer_title_over_refnames',
  'settings.prefer_title_over_refnames',
  'targets.typescript.options.package_manager',
  'diagnostics',
  'diagnostics.ignored',
  'diagnostics.ignored.*',
  'diagnostics.ignored.*[].reason',
  'diagnostics.ignored.*[].location',
  'diagnostics.ignored.*[].target',
  'openapi.transforms',
  'openapi.transforms[].command',
  'openapi.transforms[].reason',
  'openapi.transforms[].args',
  'openapi.transforms[].args.target',
  'openapi.transforms[].args.target[].matches_schema',
  'openapi.transforms[].args.target[].ignore',
  'openapi.transforms[].args.value',
  'openapi.transforms[].args.template',
  'openapi.transforms[].args.keys',
  'openapi.transforms[].args.from',
  'openapi.transforms[].args.to',
  'openapi.transformations',
  'openapi.transformations[].command',
  'openapi.transformations[].reason',
  'openapi.transformations[].args',
  'openapi.transformations[].args.target',
  'openapi.transformations[].args.target[].matches_schema',
  'openapi.transformations[].args.target[].ignore',
  'openapi.transformations[].args.value',
  'openapi.transformations[].args.template',
  'openapi.transformations[].args.keys',
  'openapi.transformations[].args.from',
  'openapi.transformations[].args.to',
];
