import type { IImportSite } from './i-import-site.js';

/**
 * One Runscope script and where it was found, ready to convert.
 */
export interface IScriptEntry {
  /** The script text. */
  text: string;
  /** The site of the script text. */
  site: IImportSite;
}
