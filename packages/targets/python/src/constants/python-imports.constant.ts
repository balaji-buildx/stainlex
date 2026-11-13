import type { IPythonImport } from '../interfaces/i-python-import.js';

/**
 * Builds a library import.
 *
 * @param module - the library module, such as `typing`.
 * @param name - the imported name.
 * @returns the import.
 */
function toLibraryImport(module: string, name: string): IPythonImport {
  return { module, name, isPackageModule: false };
}

/**
 * Builds an import from the SDK package's runtime.
 *
 * @param module - the runtime module, such as `_models`.
 * @param name - the imported name.
 * @returns the import.
 */
function toRuntimeImport(module: string, name: string): IPythonImport {
  return { module, name, isPackageModule: true };
}

/**
 * Every library and runtime name the generated `types/` modules import, each declared once. The
 * modules are the observed ones (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 5): `typing` for `List`, `Dict`, `Iterable`, `Union` and `Optional`
 * (`O types/vehicles_for_agency_list_response.py:3@b90fe1f`); `typing_extensions` for `Literal`,
 * `Required`, `Annotated`, `TypeAlias` and `TypedDict`
 * (`A types/completion_create_params.py:6@40155da`); pydantic's `Field` as `FieldInfo`
 * (`O types/agency_retrieve_response.py:5@b90fe1f`); `datetime` from `datetime`
 * (`A types/model_info.py:4@40155da`); and the runtime's `BaseModel`, `PropertyInfo` and
 * `SequenceNotStr` (`A types/completion_create_params.py:8-9@40155da`). `pagination.py` adds `Generic`,
 * `TypeVar`, `Any`, `cast`, `override`, `Protocol` and `runtime_checkable`, and the base client's page
 * names (`A pagination.py:3-6@40155da`, `L pagination.py:3-6@a345491`).
 */
export const pythonImports = {
  list: toLibraryImport('typing', 'List'),
  dict: toLibraryImport('typing', 'Dict'),
  iterable: toLibraryImport('typing', 'Iterable'),
  union: toLibraryImport('typing', 'Union'),
  optional: toLibraryImport('typing', 'Optional'),
  literal: toLibraryImport('typing_extensions', 'Literal'),
  required: toLibraryImport('typing_extensions', 'Required'),
  annotated: toLibraryImport('typing_extensions', 'Annotated'),
  typeAlias: toLibraryImport('typing_extensions', 'TypeAlias'),
  typedDict: toLibraryImport('typing_extensions', 'TypedDict'),
  fieldInfo: toLibraryImport('pydantic', 'Field as FieldInfo'),
  datetime: toLibraryImport('datetime', 'datetime'),
  baseModel: toRuntimeImport('_models', 'BaseModel'),
  propertyInfo: toRuntimeImport('_utils', 'PropertyInfo'),
  sequenceNotStr: toRuntimeImport('_types', 'SequenceNotStr'),
  any: toLibraryImport('typing', 'Any'),
  cast: toLibraryImport('typing', 'cast'),
  generic: toLibraryImport('typing', 'Generic'),
  typeVar: toLibraryImport('typing', 'TypeVar'),
  override: toLibraryImport('typing_extensions', 'override'),
  protocol: toLibraryImport('typing_extensions', 'Protocol'),
  runtimeCheckable: toLibraryImport('typing_extensions', 'runtime_checkable'),
  basePage: toRuntimeImport('_base_client', 'BasePage'),
  baseSyncPage: toRuntimeImport('_base_client', 'BaseSyncPage'),
  baseAsyncPage: toRuntimeImport('_base_client', 'BaseAsyncPage'),
  pageInfo: toRuntimeImport('_base_client', 'PageInfo'),
} as const satisfies Readonly<Record<string, IPythonImport>>;
