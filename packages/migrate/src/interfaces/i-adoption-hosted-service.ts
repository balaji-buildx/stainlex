import type { HostedServiceStatus } from '../enums/hosted-service-status.enum.js';

/**
 * One row of the adoption report's hosted-services list: H1 to H12 of the publishing handover.
 */
export interface IAdoptionHostedService {
  /** The row's id, `H1` to `H12`. */
  id: string;
  /** The hosted piece. */
  name: string;
  /** How adoption leaves it. */
  status: HostedServiceStatus;
  /** What replaces it, or what the customer does, as the publishing handover words it. */
  detail: string;
}
