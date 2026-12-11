/** Where one CI provider's workflow comes from and goes to (F48, appendix §G). */
export interface IMonitorWorkflowTarget {
  /** The template's file name under `packages/monitor/templates/`. */
  templateFileName: string;
  /** The path `init` writes when `--output` is not given, relative to the working directory. */
  defaultPath: string;
}
