/** One file a target writes, from its template (F48, appendix §G; M16 design §7). */
export interface IMonitorWorkflowFile {
  /** The template's file name under `packages/monitor/templates/`. */
  templateFileName: string;
  /** The path `init` writes it at, relative to the working directory or, for a serverless target, to `--output`. */
  defaultPath: string;
}
