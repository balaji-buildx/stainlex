/** What one scenario run is under, to find the `targetExceptions` entry that holds for it (M5 task 425). */
export interface IExceptionScope {
  /** The target being run. */
  target: string;
  /** The build variant the scenario's fixture was built under. */
  buildVariant: string;
  /** The run variant the scenario is replayed under. */
  runVariant: string;
}
