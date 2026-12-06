import type { IGoSyntheticPagedFixture } from '../interfaces/i-go-synthetic-paged-fixture.js';

/** The security block both synthetic specs end with. */
const bearerSecurity = `  securitySchemes:
    BearerAuth: { type: http, scheme: bearer }
security:
  - BearerAuth: []
`;

/** The client options block both synthetic configs share. */
const clientSettings = (prefix: string): string => `client_settings:
  opts:
    api_key: { type: string, read_env: ${prefix}_API_KEY, auth: { security_scheme: BearerAuth } }
`;

/**
 * A's `models.list` in miniature on v2: A's `page` scheme (the spec of A's `ModelListParams`:
 * `after_id`, `before_id`, `limit` and the `anthropic-beta` header, a list of the open enum
 * `AnthropicBeta`, A model.go:296-310@80df704 and spec anthropic-04225437-openapi.yml:15163-15166), so
 * the written `ListAutoPaging` can be read against A model.go:89-90@80df704.
 */
export const anthropicPagedShape: IGoSyntheticPagedFixture = {
  name: "A's models.list (v2, the page scheme)",
  referenceDirectory: 'anthropic-sdk-go-1.31.0',
  spec: `openapi: 3.0.3
info: { title: Models API, version: 1.0.0 }
paths:
  /v1/models:
    get:
      operationId: listModels
      parameters:
        - { name: after_id, in: query, schema: { type: string } }
        - { name: before_id, in: query, schema: { type: string } }
        - { name: limit, in: query, schema: { type: integer } }
        - { name: anthropic-beta, in: header, schema: { type: array, items: { $ref: '#/components/schemas/AnthropicBeta' } } }
      responses:
        '200':
          description: A page.
          content:
            application/json:
              schema:
                type: object
                required: [data, has_more]
                properties:
                  data: { type: array, items: { $ref: '#/components/schemas/ModelInfo' } }
                  has_more: { type: boolean }
                  first_id: { type: string, nullable: true }
                  last_id: { type: string, nullable: true }
components:
  schemas:
    ModelInfo: { type: object, required: [id], properties: { id: { type: string } } }
    AnthropicBeta: { anyOf: [{ type: string }, { type: string, enum: [message-batches-2024-09-24] }] }
${bearerSecurity}`,
  config: `organization: { name: modco }
environments:
  production: https://api.modco.invalid
${clientSettings('MODCO')}pagination:
  - name: page
    type: cursor
    request:
      before_id: { type: string, nullable: true, x-stainless-pagination-property: { purpose: previous_cursor_param } }
      after_id: { type: string, nullable: true, x-stainless-pagination-property: { purpose: next_cursor_param } }
    response:
      data: { type: array, x-stainless-pagination-property: { purpose: items } }
      has_more: { type: boolean, x-stainless-pagination-property: { purpose: has_next_page } }
      first_id: { type: string, nullable: true, x-stainless-pagination-property: { purpose: previous_cursor_field } }
      last_id: { type: string, nullable: true, x-stainless-pagination-property: { purpose: next_cursor_field } }
resources:
  models:
    models: { model_info: ModelInfo, anthropic_beta: AnthropicBeta }
    methods:
      list: { endpoint: get /v1/models, paginated: page }
targets:
  go: { package_name: modco, options: { go_module_path_override: example.invalid/modco-go, enable_v2: true } }
`,
  lines: [
    {
      path: 'model.go',
      line: 89,
      text: 'func (r *ModelService) ListAutoPaging(ctx context.Context, params ModelListParams, opts ...option.RequestOption) *pagination.PageAutoPager[ModelInfo] {',
    },
    {
      path: 'model.go',
      line: 90,
      text: 'return pagination.NewPageAutoPager(r.List(ctx, params, opts...))',
    },
    {
      path: 'packages/pagination/pagination.go',
      line: 95,
      text: 'type PageAutoPager[T any] struct {',
    },
  ],
};

/**
 * K's `users.list` in miniature on v1: K's `entries_cursor` scheme (K's config
 * `knocklabs-docs-7f0146cf` stainless.yml:346-371, its cursor in `page_info`), so the written
 * `ListAutoPaging` can be read against K user.go:81-82@4b86a0d.
 */
export const knockPagedShape: IGoSyntheticPagedFixture = {
  name: "K's users.list (v1, the entries_cursor scheme)",
  referenceDirectory: 'knock-go-1.5.0',
  spec: `openapi: 3.0.3
info: { title: Users API, version: 1.0.0 }
paths:
  /v1/users:
    get:
      operationId: listUsers
      parameters:
        - { name: after, in: query, schema: { type: string } }
      responses:
        '200':
          description: A page.
          content:
            application/json:
              schema:
                type: object
                properties:
                  entries: { type: array, items: { $ref: '#/components/schemas/User' } }
                  page_info: { type: object, properties: { after: { type: string } } }
components:
  schemas:
    User: { type: object, required: [id], properties: { id: { type: string } } }
${bearerSecurity}`,
  config: `organization: { name: usrco }
environments:
  production: https://api.usrco.invalid
${clientSettings('USRCO')}pagination:
  - name: entries_cursor
    type: cursor
    request:
      after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_param } }
    response:
      entries: { type: array, x-stainless-pagination-property: { purpose: items } }
      page_info:
        type: object
        properties:
          after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_field } }
resources:
  users:
    models: { user: User }
    methods:
      list: { endpoint: get /v1/users, paginated: entries_cursor }
targets:
  go: { package_name: usrco, options: { go_module_path_override: example.invalid/usrco-go } }
`,
  lines: [
    {
      path: 'user.go',
      line: 81,
      text: 'func (r *UserService) ListAutoPaging(ctx context.Context, query UserListParams, opts ...option.RequestOption) *pagination.EntriesCursorAutoPager[User] {',
    },
    {
      path: 'user.go',
      line: 82,
      text: 'return pagination.NewEntriesCursorAutoPager(r.List(ctx, query, opts...))',
    },
    {
      path: 'packages/pagination/pagination.go',
      line: 90,
      text: 'type EntriesCursorAutoPager[T any] struct {',
    },
  ],
};
