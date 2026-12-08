/** What the tier C pairing probe compares: the endpoint count and the resource and method set of one `api.md`. */
export interface IPairingSurface {
  /** The number of endpoints. */
  endpointCount: number;
  /** One `resource.method` entry per method. Order and repeats do not matter. */
  resourceMethods: string[];
}
