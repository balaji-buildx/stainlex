/**
 * One entry of an environment's `integrations`. Its shape is UNCONFIRMED (raw 10 section 1.2).
 */
export interface IRunscopeFixtureIntegration {
  /** The integration kind, for example `slack`. */
  integration_type: string;
}
