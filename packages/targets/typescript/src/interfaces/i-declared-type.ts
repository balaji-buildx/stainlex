import type { TypeReference } from '@stainlex/sdk-model';

/**
 * A type declared as a response type is (a method's response, or a websocket event union or query):
 * what the unwritable-shape finder checks it by.
 */
export interface IDeclaredType {
  /** Its declared name, or `null` for a response written in place. */
  name: string | null;
  /** The type. */
  type: TypeReference;
  /**
   * What has the type, for the findings on it written in place, for example
   * `the response of method cards.list`.
   */
  subject: string;
  /**
   * What kind of declaration it is, which with its name says what declares an interface's members,
   * for example `response type` in `response type CardListResponse`.
   */
  declaredKind: string;
  /** The spec node that locates the findings, or `null`. */
  specPointer: string | null;
  /**
   * The config key that locates findings without a key of their own, such as a websocket method's
   * `resources.realtime.methods.connect`, or `null`.
   */
  configKeyPath: string | null;
}
