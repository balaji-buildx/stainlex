/**
 * The kinds of section a README is made of. A target's language profile lists the ones its README
 * has, in its order (`ILanguageProfile.readmeSectionPlan`), and the artefacts package writes each one
 * for that target, leaving out a section the SDK has no feature for. Unconfirmed name.
 */
export enum ReadmeSectionKind {
  /** The title, the one-line description and the documentation link. */
  introduction = 'introduction',
  /** The install command. */
  installation = 'installation',
  /** The import, the client and the headline call. */
  usage = 'usage',
  /** Reading a streamed response, present when a method streams. */
  streaming = 'streaming',
  /** Writing parameters that are objects or arrays, present when a README example sets one. */
  nestedParams = 'nestedParams',
  /** Passing a file to a method that takes one, present when a method uploads files. */
  fileUploads = 'fileUploads',
  /** The error classes and the status-to-class table. */
  errors = 'errors',
  /** The retry default and how to change it. */
  retries = 'retries',
  /** The timeout default and how to change it. */
  timeouts = 'timeouts',
  /** Reading every page of a list call, present when a method is paginated. */
  pagination = 'pagination',
  /** The heading that groups the sections about using the client beyond its methods. */
  advancedUsage = 'advancedUsage',
  /** Building a client with only some resources, present when tree-shaking is on. */
  treeShaking = 'treeShaking',
  /** Reading the raw response of a call. */
  rawResponses = 'rawResponses',
  /** The log level, the log environment variable and the logger. */
  logging = 'logging',
  /** Calling an endpoint that has no method. */
  undocumentedRequests = 'undocumentedRequests',
  /** Configuring the HTTP client. */
  httpAgent = 'httpAgent',
  /** Setting headers on every request. */
  defaultHeaders = 'defaultHeaders',
  /** Using the client in a browser. */
  browserSupport = 'browserSupport',
  /** Where the package's version is found. */
  versioning = 'versioning',
  /** The language and runtime versions the SDK supports. */
  requirements = 'requirements',
  /** The line that says what generated the SDK, when the config keeps it. */
  attribution = 'attribution',
}
