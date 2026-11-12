import type { IBuildOutcome, IBuildRequest } from '@stainlex/core';
import type { Command } from 'commander';

/**
 * Calls the pipeline for a pipeline command: given the command line's request, it returns the
 * outcome to print.
 */
export type PipelineCall = (request: IBuildRequest) => Promise<IBuildOutcome>;

/**
 * Runs a pipeline command for a parsed command line: builds the request from the global flags,
 * calls the {@link PipelineCall} with it, prints the outcome and records the exit code.
 *
 * @param command - the command being run, whose flags and global flags are read.
 * @param pipelineCall - calls the pipeline with the request built from the global flags.
 */
export type PipelineRunner = (command: Command, pipelineCall: PipelineCall) => Promise<void>;
