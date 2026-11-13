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
 * Every other name is PascalCased as written; whether Stainless renames `update` or any other name
 * is UNCONFIRMED.
 */
export const goMethodNameOverrides: ReadonlyMap<string, string> = new Map([
  ['create', 'New'],
  ['retrieve', 'Get'],
]);
