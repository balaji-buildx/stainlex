/**
 * The two Go SDK surfaces F23 writes: the v1 surface of the lithic-go and OneBusAway vintage, and the
 * v2 surface of the hypeman-go and anthropic-sdk-go vintage (D99, ON-16). They name some things
 * differently, so a naming rule that differs is read through the surface.
 */
export enum GoSurface {
  v1 = 'v1',
  v2 = 'v2',
}
