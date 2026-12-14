import type { ICliCommandDoc } from '../src/interfaces/i-cli-command-doc.js';
import type { ICliOptionDoc } from '../src/interfaces/i-cli-option-doc.js';

/** Opens the generated block of a page. */
export const generatedStart: string;
/** Closes the generated block of a page. */
export const generatedEnd: string;

/** A page whose generated block the generator owns. */
export interface ICliReferencePage {
  /** The page, POSIX-separated, relative to the repository root. */
  relativePath: string;
  /** The generated block, without the markers. */
  block: string;
  /** The whole page, written when it does not exist. */
  skeleton: string;
}

/** The file name of a command's page, for example `monitor-import-runscope.md`. */
export function toPageFileName(path: string): string;

/** The generated block of a command page (without the markers). */
export function renderCommandBlock(
  command: ICliCommandDoc,
  globalOptions: readonly ICliOptionDoc[],
  commandsByPath: ReadonlyMap<string, ICliCommandDoc>,
): string;

/** The generated block of `global-flags.md` (without the markers). */
export function renderGlobalFlagsBlock(globalOptions: readonly ICliOptionDoc[]): string;

/** The command map table, linking each command page under `linkPrefix`. */
export function renderCommandMapBlock(
  commands: readonly ICliCommandDoc[],
  linkPrefix: string,
): string;

/** Every page the generator owns a block of. */
export function planPages(
  commands: readonly ICliCommandDoc[],
  globalOptions: readonly ICliOptionDoc[],
): ICliReferencePage[];

/** Replaces the text between the markers; throws when a marker is missing. */
export function replaceGeneratedBlock(text: string, block: string, relativePath: string): string;

/** Writes (or with `isCheck`, only lists) the stale or missing pages. */
export function syncPages(
  root: string,
  pages: readonly ICliReferencePage[],
  isCheck: boolean,
): Promise<string[]>;
