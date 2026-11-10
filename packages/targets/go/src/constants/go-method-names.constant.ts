/**
 * Config method names the Go surface renames, by config name. `create` becomes `New`: the reference
 * SDK's config has `create: post /images` (`test/fixtures/config/real/kernel-hypeman/stainless.yml`) and its
 * code `ImageService.New` (H:image.go:42@8dd4897). Every other name is PascalCased as written; whether
 * Stainless renames `retrieve` or `update` too is UNCONFIRMED.
 */
export const goMethodNameOverrides: ReadonlyMap<string, string> = new Map([['create', 'New']]);
