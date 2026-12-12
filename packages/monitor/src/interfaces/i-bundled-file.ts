/** One monitor file carried in a bundle (F48, M16 appendix A.1): its path and its text. */
export interface IBundledFile {
  /** The file's path, `/`-separated, as the loader reads it (`<directory>/<relative path>`). */
  readonly path: string;
  /** The file's UTF-8 text. */
  readonly text: string;
}
