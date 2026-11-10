/**
 * The pnpm error codes that mean an offline install found something missing from the local store or
 * metadata cache. Read from pnpm 11.20.0's own source (`PnpmError('NO_OFFLINE_META')`,
 * `PnpmError('NO_OFFLINE_TARBALL')`; `PnpmError` prefixes `ERR_PNPM_`), not from its docs.
 */
export const offlineMissErrorCodes: readonly string[] = [
  'ERR_PNPM_NO_OFFLINE_META',
  'ERR_PNPM_NO_OFFLINE_TARBALL',
];

/** The command that seeds the store and metadata cache the offline install reads. */
export const seedCommand = 'node tools/seed-sdk-store.mjs';

/**
 * Puts a precondition hint in front of an offline install's output when pnpm reports an offline miss,
 * so a red `f34-acceptance-5` names the seed step instead of showing only pnpm's raw error.
 *
 * @param output - what the offline install printed.
 * @returns the output, headed by the hint when it holds an offline-miss code; otherwise unchanged.
 */
export function withOfflineSeedHint(output: string): string {
  if (!offlineMissErrorCodes.some((code) => output.includes(code))) {
    return output;
  }
  return [
    `PRECONDITION: the offline install needs a seeded pnpm store and metadata cache. Run \`${seedCommand}\``,
    '(the "Seed the pnpm store" step in CI, with the same pnpm store and cache directories) once, online,',
    'then run this test again.',
    '',
    output,
  ].join('\n');
}
