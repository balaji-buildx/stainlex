import type {
  IDeterminismManifest,
  IManifestDivergence,
  IManifestDivergenceKind,
  ITreeManifest,
} from './interfaces/i-determinism-manifest.ts';

/**
 * Names how a path that differs is absent or changed.
 *
 * @param firstHash - the path's digest in the first manifest, or null.
 * @param secondHash - the path's digest in the second manifest, or null.
 * @returns the kind of divergence.
 */
function classifyPath(
  firstHash: string | null,
  secondHash: string | null,
): IManifestDivergenceKind {
  if (firstHash === null) {
    return 'missing-in-first';
  }
  return secondHash === null ? 'missing-in-second' : 'different';
}

/**
 * Lists the paths of one fixture that differ between two builds of it.
 *
 * @param fixture - the fixture's name.
 * @param first - its manifest from the first machine.
 * @param second - its manifest from the second machine.
 * @returns every path whose digest differs or that only one side has, in path order.
 */
function compareFixtureFiles(
  fixture: string,
  first: ITreeManifest,
  second: ITreeManifest,
): IManifestDivergence[] {
  const paths = [...new Set([...Object.keys(first.files), ...Object.keys(second.files)])].sort();
  const divergences: IManifestDivergence[] = [];
  for (const path of paths) {
    const firstHash = first.files[path] ?? null;
    const secondHash = second.files[path] ?? null;
    if (firstHash !== secondHash) {
      divergences.push({
        fixture,
        path,
        kind: classifyPath(firstHash, secondHash),
        firstHash,
        secondHash,
      });
    }
  }
  return divergences;
}

/**
 * Reports a fixture that only one machine built.
 *
 * @param fixture - the fixture's name.
 * @param firstTree - its manifest from the first machine, if it was built there.
 * @param secondTree - its manifest from the second machine, if it was built there.
 * @returns the one divergence, with an empty path.
 */
function reportMissingFixture(
  fixture: string,
  firstTree: ITreeManifest | undefined,
  secondTree: ITreeManifest | undefined,
): IManifestDivergence {
  return {
    fixture,
    path: '',
    kind: firstTree === undefined ? 'missing-in-first' : 'missing-in-second',
    firstHash: firstTree?.treeHash ?? null,
    secondHash: secondTree?.treeHash ?? null,
  };
}

/**
 * Compares one fixture's two builds, either of which may be absent.
 *
 * @param fixture - the fixture's name.
 * @param firstTree - its manifest from the first machine, if it was built there.
 * @param secondTree - its manifest from the second machine, if it was built there.
 * @returns the fixture's divergences; empty when both builds agree.
 */
function compareFixture(
  fixture: string,
  firstTree: ITreeManifest | undefined,
  secondTree: ITreeManifest | undefined,
): IManifestDivergence[] {
  if (firstTree === undefined || secondTree === undefined) {
    return [reportMissingFixture(fixture, firstTree, secondTree)];
  }
  const fileDivergences = compareFixtureFiles(fixture, firstTree, secondTree);
  if (fileDivergences.length === 0 && firstTree.treeHash !== secondTree.treeHash) {
    return [
      {
        fixture,
        path: '',
        kind: 'different',
        firstHash: firstTree.treeHash,
        secondHash: secondTree.treeHash,
      },
    ];
  }
  return fileDivergences;
}

/**
 * Compares two determinism manifests, built on two machines from the same commit.
 *
 * @remarks
 * Pure: it reads nothing and prints nothing. A fixture present on one side only is reported once,
 * with an empty path. A fixture whose tree hashes differ but whose per-file digests all agree is
 * reported as a `different` entry with an empty path, because a tree hash that disagrees with its
 * own files means the manifest itself is corrupt, and must not pass as equal.
 *
 * @param first - the first machine's manifest.
 * @param second - the second machine's manifest.
 * @returns every divergence, ordered by fixture name then path; empty when the builds are identical.
 */
export function compareManifests(
  first: IDeterminismManifest,
  second: IDeterminismManifest,
): IManifestDivergence[] {
  const names = [
    ...new Set([...Object.keys(first.fixtures), ...Object.keys(second.fixtures)]),
  ].sort();
  return names.flatMap((fixture) =>
    compareFixture(fixture, first.fixtures[fixture], second.fixtures[fixture]),
  );
}
