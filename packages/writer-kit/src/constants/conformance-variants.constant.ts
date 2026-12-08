import type { IConformanceBuildVariant } from '../interfaces/i-conformance-build-variant.js';

/**
 * The run variants of a conformance driver that replays each scenario one way (M5 task 402).
 */
export const singleConformanceRunVariants: readonly string[] = ['default'];

/**
 * The build variants of a conformance driver that builds each fixture one way: `default`, which
 * overlays no target option (M5 task 402).
 */
export const singleConformanceBuildVariants: readonly IConformanceBuildVariant[] = [
  { name: 'default', targetOptions: {} },
];
