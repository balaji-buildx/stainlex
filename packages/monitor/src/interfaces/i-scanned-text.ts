/** One text a sentinel scan reads, with the label a leak is reported under. */
export interface IScannedText {
  /** The file path, or `text <index>` for a printed text. */
  name: string;
  /** What the file or output holds. */
  text: string;
}
