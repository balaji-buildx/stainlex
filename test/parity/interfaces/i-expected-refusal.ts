/**
 * How stainlex must refuse an input: a failure or a diagnostic with this code, whose message
 * contains this fragment.
 */
export interface IExpectedRefusal {
  /** The failure's code, such as `unwritableSdkModel`, or an Error diagnostic's code. */
  code: string;
  /** Text the message must contain, naming what was refused. */
  messageFragment: string;
}
