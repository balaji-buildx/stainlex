/**
 * Config method names the Go surface renames, by config name, the same on both surfaces:
 * - `create` becomes `New`: the reference SDK's config has `create: post /images`
 *   (`test/fixtures/config/real/kernel-hypeman/stainless.yml`) and its code `ImageService.New`
 *   (H:image.go:42@8dd4897).
 * - `retrieve` becomes `Get`: `retrieve: get /api/where/agency/{agencyID}.json`
 *   (`test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml:17`) gives `AgencyService.Get`
 *   (O:agency.go:37-38@f279718), and `retrieve: get /devices/{id}`
 *   (`test/fixtures/config/real/kernel-hypeman/stainless.yml:195`) gives `DeviceService.Get`
 *   (H:device.go:50@8dd4897); L names it `Get` too (L:card.go:64@008aeaf).
 *
 * - Since task 639 each renames the leading word of a longer name too: `create_from_archive` is
 *   `NewFromArchive` (H:volume.go:76@8dd4897), `retrieve_signals` `GetSignals`
 *   (L:account.go:98@008aeaf), `retrieve_metadata` `GetMetadata` (A:betafile.go:106@80df704); no pin
 *   writes a `Create…` or `Retrieve…` method.
 *
 * Every other name is PascalCased as written; whether Stainless renames `update` or any other name
 * is UNCONFIRMED.
 */
export const goMethodNameOverrides: ReadonlyMap<string, string> = new Map([
  ['create', 'New'],
  ['retrieve', 'Get'],
]);

/**
 * The fixed names a v2 method's body sees besides its arguments (H:volume.go:46-60@8dd4897;
 * `GoServiceRenderer`): the receiver, the context, the options, the error result, the local path
 * and the packages the body calls. A path argument named like one fails to compile, so the
 * name-clash check refuses it.
 */
export const goMethodScopeNames: readonly string[] = [
  'r',
  'ctx',
  'opts',
  'err',
  'path',
  'errors',
  'fmt',
  'http',
  'option',
  'requestconfig',
  'slices',
];
