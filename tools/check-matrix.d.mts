import type {
  IMatrixLeg,
  IMatrixOutcome,
  IToolchainProbes,
} from './interfaces/toolchain-check.interface.ts';

/** Every cell of the matrix, in the order it runs and is reported. */
export const matrixLegs: readonly IMatrixLeg[];

/** Looks a cell's interpreter up, offline: the `Toolchain/NotFound` line when it is missing. */
export function findLegProblem(leg: IMatrixLeg, probes: IToolchainProbes): string | null;

/** Runs every cell, reporting each: skipped, failed on a missing interpreter, or run. */
export function runMatrix(
  legs: readonly IMatrixLeg[],
  probes: IToolchainProbes,
  runLeg: (leg: IMatrixLeg) => boolean,
): IMatrixOutcome[];
