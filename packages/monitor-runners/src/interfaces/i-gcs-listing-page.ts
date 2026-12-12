/**
 * One page of a Cloud Storage object listing (objects.list), reduced to what the client reads.
 */
export interface IGcsListingPage {
  /** The names of the page's objects. */
  names: string[];
  /** The token of the next page; `null` on the last. */
  nextPageToken: string | null;
}
