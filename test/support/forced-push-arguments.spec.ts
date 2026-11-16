import { describe, expect, it } from 'vitest';

import { listForcedPushArguments } from './forced-push-arguments.mts';

const sha = 'a'.repeat(40);
const lease = `--force-with-lease=refs/heads/integrated--merge-conflict:${sha}`;

describe('listForcedPushArguments', () => {
  it.each([
    '--force',
    '--force=origin',
    '--force-with-lease',
    '--force-with-lease=main',
    '--force-with-lease=refs/heads/main',
    '--force-if-includes',
    '-f',
    '-fu',
    '-uf',
    '-qfu',
    '+main',
    '+refs/heads/main:refs/heads/main',
  ])('finds %s', (forced) => {
    expect(listForcedPushArguments(['push', forced, 'origin', 'refs/heads/main'])).toEqual([
      forced,
    ]);
  });

  it('finds a full-sha lease on a push that deletes nothing', () => {
    expect(listForcedPushArguments(['push', lease, 'origin', 'refs/heads/next'])).toEqual([lease]);
  });

  it('finds a lease with a short sha or on a non-branch ref, even with --delete', () => {
    const shortSha = '--force-with-lease=refs/heads/next:abc123';
    const tagRef = `--force-with-lease=refs/tags/v1:${sha}`;
    expect(listForcedPushArguments(['push', shortSha, 'origin', '--delete', 'next'])).toEqual([
      shortSha,
    ]);
    expect(listForcedPushArguments(['push', tagRef, 'origin', '--delete', 'v1'])).toEqual([tagRef]);
  });

  it('allows a fast-forward push and the leased delete of a review branch', () => {
    expect(
      listForcedPushArguments([
        'push',
        '--quiet',
        '-u',
        'origin',
        'refs/heads/next:refs/heads/next',
      ]),
    ).toEqual([]);
    expect(
      listForcedPushArguments([
        'push',
        lease,
        'origin',
        '--delete',
        'refs/heads/integrated--merge-conflict',
      ]),
    ).toEqual([]);
  });
});
