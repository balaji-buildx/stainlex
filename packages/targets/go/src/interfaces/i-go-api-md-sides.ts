/** The sides of the wire that use one declared model, which decide the lists `api.md` names it in. */
export interface IGoApiMdSides {
  /** Whether a response uses the model, so it is listed under `Response Types:`. */
  hasResponse: boolean;
  /** Whether a request uses the model, so it is listed under `Params Types:`. */
  hasParams: boolean;
}
