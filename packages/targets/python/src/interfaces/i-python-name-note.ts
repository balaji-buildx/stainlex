/**
 * A Note about a name Python does not allow, found while naming (task 408). The writer's inspection
 * (task 417) turns it into a `Python/NameNotAllowed` Note.
 */
export interface IPythonNameNote {
  /** The catalogued diagnostic code, `Python/NameNotAllowed`. */
  code: string;
  /** What is not allowed, naming the name, for example `the model name None is a Python keyword`. */
  description: string;
}
