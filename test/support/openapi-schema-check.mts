import type {
  IJsonObject,
  IJsonValue,
  IOpenApiDocument,
  IOpenApiParameter,
  IOpenApiResponse,
  IOpenApiSchema,
  ISchemaCheckContext,
} from './interfaces/i-openapi-document.js';

/** The prefix of every reference this check resolves. */
const schemaRefPrefix = '#/components/schemas/';

/** The prefix of every response reference this check resolves. */
const responseRefPrefix = '#/components/responses/';

/** The prefix of every parameter reference this check resolves. */
const parameterRefPrefix = '#/components/parameters/';

/**
 * Says whether a JSON value is an array.
 *
 * @param value - the value.
 * @returns `true` for an array.
 */
function isJsonArray(value: IJsonValue): value is readonly IJsonValue[] {
  return Array.isArray(value);
}

/**
 * Says whether a JSON value is an object.
 *
 * @param value - the value.
 * @returns `true` for a non-null, non-array object.
 */
function isJsonObject(value: IJsonValue): value is IJsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Follows a schema reference, if it is one.
 *
 * @param document - the description.
 * @param schema - a schema or a reference.
 * @returns the schema the reference names, or the schema itself.
 * @throws Error when the reference is not a `#/components/schemas/` one the description holds.
 */
export function resolveSchema(document: IOpenApiDocument, schema: IOpenApiSchema): IOpenApiSchema {
  if (schema.$ref === undefined) {
    return schema;
  }
  const target = document.components.schemas[schema.$ref.replace(schemaRefPrefix, '')];
  if (!schema.$ref.startsWith(schemaRefPrefix) || target === undefined) {
    throw new Error(`The check cannot resolve ${schema.$ref}.`);
  }
  return resolveSchema(document, target);
}

/**
 * Follows a response reference, if it is one.
 *
 * @param document - the description.
 * @param response - a response or a reference.
 * @returns the response the reference names, or the response itself.
 * @throws Error when the reference is not a `#/components/responses/` one the description holds.
 */
export function resolveResponse(
  document: IOpenApiDocument,
  response: IOpenApiResponse,
): IOpenApiResponse {
  if (response.$ref === undefined) {
    return response;
  }
  const target = document.components.responses[response.$ref.replace(responseRefPrefix, '')];
  if (!response.$ref.startsWith(responseRefPrefix) || target === undefined) {
    throw new Error(`The check cannot resolve ${response.$ref}.`);
  }
  return resolveResponse(document, target);
}

/**
 * Follows a parameter reference, if it is one.
 *
 * @param document - the description.
 * @param parameter - a parameter or a reference.
 * @returns the parameter the reference names, or the parameter itself.
 * @throws Error when the reference is not a `#/components/parameters/` one the description holds.
 */
export function resolveParameter(
  document: IOpenApiDocument,
  parameter: IOpenApiParameter,
): IOpenApiParameter {
  if (parameter.$ref === undefined) {
    return parameter;
  }
  const target = document.components.parameters[parameter.$ref.replace(parameterRefPrefix, '')];
  if (!parameter.$ref.startsWith(parameterRefPrefix) || target === undefined) {
    throw new Error(`The check cannot resolve ${parameter.$ref}.`);
  }
  return resolveParameter(document, target);
}

/**
 * Says whether a schema, or a member of its `allOf`, allows `null`.
 *
 * @param document - the description.
 * @param schema - the schema.
 * @returns whether `null` is allowed.
 */
function allowsNull(document: IOpenApiDocument, schema: IOpenApiSchema): boolean {
  const resolved = resolveSchema(document, schema);
  return (
    resolved.nullable === true ||
    (resolved.allOf ?? []).some((member) => allowsNull(document, member))
  );
}

/**
 * Checks a value's JSON type against a schema's `type`.
 *
 * @param schema - the resolved schema.
 * @param value - the non-null value.
 * @param path - where the value is, for the message.
 * @returns the violations, empty when the type is right or the schema names none.
 */
function checkType(schema: IOpenApiSchema, value: IJsonValue, path: string): string[] {
  const checks: Readonly<Record<string, boolean>> = {
    string: typeof value === 'string',
    integer: typeof value === 'number' && Number.isInteger(value),
    number: typeof value === 'number',
    boolean: typeof value === 'boolean',
    array: Array.isArray(value),
    object: isJsonObject(value),
  };
  if (schema.type === undefined || checks[schema.type] !== false) {
    return [];
  }
  return [`${path}: expected ${schema.type}`];
}

/**
 * Checks an array's items.
 *
 * @param context - the description and the exempt paths.
 * @param items - the items' schema.
 * @param value - the array.
 * @param path - where the array is.
 * @returns the violations.
 */
function checkItems(
  context: ISchemaCheckContext,
  items: IOpenApiSchema,
  value: readonly IJsonValue[],
  path: string,
): string[] {
  return value.flatMap((item) => checkAgainstSchema(context, items, item, `${path}[]`));
}

/**
 * Checks an object's required and present properties.
 *
 * @param context - the description and the exempt paths.
 * @param schema - the resolved schema.
 * @param value - the object.
 * @param path - where the object is.
 * @returns the violations.
 */
function checkProperties(
  context: ISchemaCheckContext,
  schema: IOpenApiSchema,
  value: IJsonObject,
  path: string,
): string[] {
  const missing = (schema.required ?? [])
    .filter((name) => !context.exemptPaths.includes(`${path}.${name}`) && value[name] === undefined)
    .map((name) => `${path}.${name}: required property is missing`);
  const present = Object.entries(schema.properties ?? {}).flatMap(([name, propertySchema]) => {
    const child = value[name];
    return child === undefined
      ? []
      : checkAgainstSchema(context, propertySchema, child, `${path}.${name}`);
  });
  return [...missing, ...present];
}

/**
 * Checks what is inside a non-null value: an array's items, or an object's properties.
 *
 * @param context - the description and the exempt paths.
 * @param schema - the resolved schema.
 * @param value - the non-null value.
 * @param path - where the value is.
 * @returns the violations.
 */
function checkChildren(
  context: ISchemaCheckContext,
  schema: IOpenApiSchema,
  value: IJsonValue,
  path: string,
): string[] {
  if (isJsonArray(value) && schema.items !== undefined) {
    return checkItems(context, schema.items, value, path);
  }
  return isJsonObject(value) ? checkProperties(context, schema, value, path) : [];
}

/**
 * Checks a non-null value against a resolved schema: type, enum, children, `allOf`, and that one
 * `oneOf` / `anyOf` branch holds.
 *
 * @param context - the description and the exempt paths.
 * @param schema - the resolved schema.
 * @param value - the non-null value.
 * @param path - where the value is.
 * @returns the violations.
 */
function checkNode(
  context: ISchemaCheckContext,
  schema: IOpenApiSchema,
  value: IJsonValue,
  path: string,
): string[] {
  const branches = [...(schema.oneOf ?? []), ...(schema.anyOf ?? [])];
  const branchViolations = branches.map((branch) =>
    checkAgainstSchema(context, branch, value, path),
  );
  const noBranchHolds = branches.length > 0 && branchViolations.every((found) => found.length > 0);
  return [
    ...checkType(schema, value, path),
    ...(schema.enum?.includes(value) === false ? [`${path}: not one of the enum values`] : []),
    ...checkChildren(context, schema, value, path),
    ...(schema.allOf ?? []).flatMap((member) => checkAgainstSchema(context, member, value, path)),
    ...(noBranchHolds ? [`${path}: no oneOf/anyOf branch holds`] : []),
  ];
}

/**
 * Checks a payload against a schema of GitHub's OpenAPI description: nullability, `type`, `enum`,
 * `allOf`, `oneOf` and `anyOf` (one branch must hold), `required`, present `properties` and `items`.
 *
 * @remarks
 * It is deliberately not a full JSON Schema validator: it checks what the description's payload
 * schemas use, and nothing else (no formats, patterns or numeric bounds). Its other blind spot is
 * `additionalProperties`: it checks only the properties a schema lists, so an extra property the
 * fake serves and the description does not know passes silently (for example list items served as
 * the full `pull-request` where `pull-request-simple` is declared).
 *
 * @param context - the description, and the paths the fake departs on, skipped by name (never
 *   silently: the spec names each).
 * @param schema - the schema, or a reference to it.
 * @param value - the payload.
 * @param path - where the payload is, `$` for the root.
 * @returns every violation, empty when the payload matches.
 */
export function checkAgainstSchema(
  context: ISchemaCheckContext,
  schema: IOpenApiSchema,
  value: IJsonValue,
  path: string,
): string[] {
  if (context.exemptPaths.includes(path)) {
    return [];
  }
  if (value === null) {
    return allowsNull(context.document, schema) ? [] : [`${path}: null is not allowed`];
  }
  return checkNode(context, resolveSchema(context.document, schema), value, path);
}
