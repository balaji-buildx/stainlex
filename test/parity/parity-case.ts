import type { IBuildCase } from './interfaces/i-build-case.js';
import type { ICompileCase } from './interfaces/i-compile-case.js';
import type { IPlannedCase } from './interfaces/i-planned-case.js';
import type { IRefuseCase } from './interfaces/i-refuse-case.js';
import type { ISurfaceCase } from './interfaces/i-surface-case.js';
import type { ISurfaceDiffCase } from './interfaces/i-surface-diff-case.js';
import type { IWireCase } from './interfaces/i-wire-case.js';

/**
 * One entry of a reference's case manifest. A planned case is told apart by its `plannedWork`.
 */
export type ParityCase =
  | IWireCase
  | IRefuseCase
  | IBuildCase
  | ISurfaceCase
  | ISurfaceDiffCase
  | ICompileCase
  | IPlannedCase;
