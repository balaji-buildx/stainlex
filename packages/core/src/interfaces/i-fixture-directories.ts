import type { IConformanceDirectories } from '@stainlex/conformance';

/**
 * Where one conformance run builds its fixtures from and into: the runner's own directories, or an
 * isolated run's copy of them (OD-68(b)).
 */
export type IFixtureDirectories = Pick<
  IConformanceDirectories,
  'fixturesDirectory' | 'builtFixturesDirectory'
>;
