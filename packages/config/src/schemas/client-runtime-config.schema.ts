import type { SchemaObject } from 'ajv';

import { credentialRoleNames } from '../constants/credential-role-names.constant.js';
import {
  anything,
  choice,
  either,
  flag,
  group,
  headerMap,
  headerNamePattern,
  mapOf,
  real,
  text,
  textList,
  whole,
} from '../constants/schema-fragments.constant.js';

const arrayFormats = ['comma', 'repeat', 'indices', 'brackets'];

/**
 * `environments`: environment name to base URL.
 *
 * @remarks
 * Documentation: config-reference-client-and-runtime, "environments". Stainlex fills an absent
 * section from `defaultSections` and says so (`Config/DefaultApplied`).
 */
export const environmentsSchema: SchemaObject = mapOf(
  text('A base URL; {var} placeholders are filled from client options with a server_variable.'),
  'Named base URLs, by environment name. The first one listed is the default.',
);

/**
 * `security`: alternative sets of schemes that satisfy authentication, each mapping to scopes.
 *
 * @remarks
 * Each entry maps scheme names to scopes; an empty entry means no auth is accepted. Typed from the reference, not enforced against the spec.
 */
export const securitySchema: SchemaObject = {
  type: 'array',
  items: mapOf(textList('Scopes needed from this scheme.'), 'A scheme name mapped to its scopes.'),
  description: 'Replaces the spec security requirements; an empty entry makes auth optional.',
};

const oauthFlowSchema: SchemaObject = group('One OAuth 2.0 flow.', {
  tokenUrl: text('The token endpoint; every flow except implicit needs one.'),
  authorizationUrl: text('The authorization endpoint, for the implicit and code flows.'),
  refreshUrl: text('The endpoint that refreshes a token.'),
  scopes: { type: 'object', description: 'The scopes the flow offers, with their descriptions.' },
});

/**
 * `security_schemes`: scheme definitions, in the OpenAPI shapes plus `x-stainless-auth`.
 *
 * @remarks
 * The scheme shapes are OpenAPI's, so only the documented keys are typed and the rest stay open.
 */
export const securitySchemesSchema: SchemaObject = mapOf(
  group('One security scheme, written as in OpenAPI.', {
    type: choice(['http', 'apiKey', 'oauth2'], 'The kind of scheme.'),
    description: text('A note about the scheme.'),
    scheme: choice(['bearer', 'basic', 'digest'], 'The HTTP auth scheme, for an http scheme.'),
    bearerFormat: text('A hint about the bearer token format.'),
    in: choice(['header', 'query'], 'Where an API key is sent; header when omitted.'),
    name: text('The header or query parameter that carries an API key.'),
    flows: mapOf(oauthFlowSchema, 'The OAuth flows: implicit, password, and so on.'),
    'x-stainless-auth': group('Stainless additions to the scheme.', {
      scheme_keyword: text('Replaces the Bearer or Basic prefix in the Authorization header.'),
      disable_base64: flag('Basic auth only: sends the credentials without base64 encoding.'),
    }),
  }),
  'Overrides the scheme definitions in the spec, by scheme name.',
);

/** One `client_settings.opts.<name>` entry. `type` is required; `auth.security_scheme` too. */
const clientOptionSchema: SchemaObject = group(
  'One extra argument of the client constructor.',
  {
    type: choice(['boolean', 'number', 'string', 'integer'], 'The type of the value.'),
    description: text('The docstring for the option.'),
    example: anything('A value used in tests and snippets.'),
    default: anything('The value used when the caller gives none.'),
    nullable: flag('Whether the caller may leave the option out.'),
    read_env: text('The environment variable the option falls back to.'),
    auth: group(
      'Marks the option as the credentials for a security scheme.',
      {
        security_scheme: text('The scheme this option supplies credentials for.'),
        role: choice(
          [...credentialRoleNames],
          'Which part of the credentials the option supplies.',
        ),
      },
      ['security_scheme'],
    ),
    server_variable: text('The {var} in an environment URL that this option fills.'),
    send_in_header: text('A header that carries the value on every request.'),
    send_as_query_param: text('A query parameter the value fills.'),
    send_as_body_param: text('A body parameter the value fills.'),
    send_as_path_param: text('A path parameter the value fills; the client or call must set it.'),
    required_in_tests: flag('Passes the option in the generated tests.'),
  },
  ['type'],
);

/**
 * `client_settings`: constructor options, default headers, retries, timeouts and idempotency.
 *
 * @remarks
 * Backs the F2 acceptance that the schema offers `read_env` with a description under `client_settings.opts.*`. Durations accept milliseconds or ISO 8601.
 * `default_timeout` is checked here only as a number or a string: the SDK model parses it
 * (`DurationService`) and raises `Config/InvalidDuration` at the key for any other value, so a bad
 * duration is reported beside every other finding instead of stopping the run (F12, M2a task 28).
 */
export const clientSettingsSchema: SchemaObject = group(
  'Settings for the generated client: options, headers, retries and timeouts.',
  {
    opts: mapOf(clientOptionSchema, 'Extra client constructor arguments, such as API keys.'),
    default_client_name: text('The name of the generated client class.'),
    default_client_example_name: text('The variable name the client has in examples.'),
    default_env_prefix: text('The prefix of generated environment variable names.'),
    idempotency: group('Idempotency-key handling.', {
      header: {
        ...text(
          "The header that carries the idempotency key: an HTTP header name of letters, digits and !#$%&'*+-.^_`|~, such as Idempotency-Key.",
        ),
        pattern: headerNamePattern,
      },
    }),
    omit_stainless_headers: flag('Stops every X-Stainless-* header from being sent.'),
    default_headers: headerMap(
      "Headers sent on every request, by HTTP header name of letters, digits and !#$%&'*+-.^_`|~.",
    ),
    default_timeout: either(
      ['number', 'string'],
      'The default timeout of one request: milliseconds, or an ISO 8601 duration of days to seconds such as PT60S.',
      { examples: [60000, 'PT60S'] },
    ),
    default_retries: group('The retry policy for failed requests.', {
      max_retries: { ...whole('Retries per request; 0 turns retrying off.'), minimum: 0 },
      initial_delay_seconds: { ...real('The wait before the first retry.'), minimum: 0 },
      max_delay_seconds: { ...real('The cap on the exponential backoff.'), minimum: 0 },
    }),
    response_headers: mapOf(text('A header value.'), 'Purpose unconfirmed in the reference.'),
    python: group('Python-only client settings.', {
      default_http_limits: group('Connection limits of the Python HTTP client.', {
        max_connections: whole('The size of the connection pool.'),
        max_keepalive_connections: whole('How many idle connections are kept alive.'),
        keepalive_expiry: real('Seconds an idle connection is kept alive.'),
      }),
    }),
  },
);

/**
 * `query_settings`: how nested objects and arrays are written into a query string.
 *
 * @remarks
 * Enum values come from the reference; the defaults it documents are applied by the F19 writer, not here.
 */
export const querySettingsSchema: SchemaObject = group('Query-string serialisation.', {
  nested_format: choice(['brackets', 'dots'], 'Writes nested objects as a[b]=c or a.b=c.'),
  array_format: choice(arrayFormats, 'How arrays are written into query strings.'),
});

/**
 * `multipart_settings`: how arrays are written into multipart bodies.
 *
 * @remarks
 * Unset means each language keeps its own default, so the schema states none.
 */
export const multipartSettingsSchema: SchemaObject = group('Multipart serialisation.', {
  array_format: choice(arrayFormats, 'How arrays are written into multipart bodies.'),
});

/**
 * The six page types a pagination scheme's `type` takes (F13), in the reference's order. The SDK
 * model's `PaginationKind` declares the same values, and a test keeps the two equal.
 */
export const paginationTypes: readonly string[] = [
  'cursor',
  'cursor_id',
  'cursor_url',
  'offset',
  'page_number',
  'fake_page',
];

const paginationSchemeSchema: SchemaObject = group('A named pagination scheme.', {
  name: text('The scheme name that a method refers to with paginated.'),
  description: text('The docstring for the scheme.'),
  type: choice(paginationTypes, 'The page type.'),
  request: { type: 'object', description: 'The request parameters involved, as schema fragments.' },
  response: { type: 'object', description: 'The response fields involved, as schema fragments.' },
  param_location: choice(['query', 'body'], 'Where the page parameters are sent.'),
  continue_on_empty_items: flag('Keeps fetching after an empty page until no next page exists.'),
});

/**
 * `pagination`: one scheme, or a list of named schemes.
 *
 * @remarks
 * Accepts a single scheme or an array of named schemes, as the reference does. Whether the scheme is honoured is the registry's concern (F13).
 */
export const paginationSchema: SchemaObject = {
  anyOf: [paginationSchemeSchema, { type: 'array', items: paginationSchemeSchema }],
  description: 'The page schemes that paginated methods refer to.',
};

/**
 * A handler's companion keys: an explicit `event` kind needs `event_type`, a `data` kind
 * `data_starts_with`, as the config reference marks them (F14, M2b task 71).
 */
const handlerKindRequirements: readonly SchemaObject[] = [
  {
    if: { required: ['kind'], properties: { kind: { const: 'event' } } },
    then: { required: ['event_type'] },
  },
  {
    if: { required: ['kind'], properties: { kind: { const: 'data' } } },
    then: { required: ['data_starts_with'] },
  },
];

/**
 * `streaming`: global server-sent-event handlers, tried in order.
 *
 * @remarks
 * Handlers are tried in order and the first match wins; ordering is not checked here. `handle` is
 * required, as the config reference marks it, and so is the key an explicit `event` or `data` kind
 * matches on (F14, M2b task 71). An `event_type` list must not be empty (M5 task 407; UNCONFIRMED for
 * Stainless, which documents no rule).
 */
export const streamingSchema: SchemaObject = group('Global SSE handling.', {
  on_event: {
    type: 'array',
    items: {
      ...group(
        'One handler; the first one that matches wins.',
        {
          kind: choice(['event', 'data', 'fallthrough'], 'What the handler matches.'),
          handle: choice(['yield', 'done', 'error', 'break', 'continue'], 'What to do on a match.'),
          // A list must name at least one type: an empty one would match nothing, and a renderer
          // would write a condition with no terms (stainlex's reading; the reference states no rule).
          event_type: either(['string', 'array', 'null'], 'The SSE event type or types to match.', {
            items: { type: 'string' },
            minItems: 1,
          }),
          data_starts_with: text('Matches when the event data starts with this text.'),
          error_property: text('A property whose presence marks the chunk as an error.'),
        },
        ['handle'],
      ),
      allOf: [...handlerKindRequirements],
    },
    description: 'The event handlers, in the order they are tried.',
  },
});
