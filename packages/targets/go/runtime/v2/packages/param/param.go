package param

import (
	"encoding/json"
	"reflect"

	"stainlex.invalid/runtime/internal/encoding/json/sentinel"
)

// NullStruct returns a param struct that is sent as the JSON value null;
// [IsNull] reports it. Give only T; PtrT is inferred.
//
//	json.Marshal(param.NullStruct[ExampleParams]()) // null
//
// An [Opt] field is set to null with [Null].
func NullStruct[T ParamStruct, PtrT InferPtr[T]]() T {
	var value T
	PtrT(&value).setMetadata(nil)
	return value
}

// Override returns a param struct that is sent as v instead of its fields,
// which are left unset. Give only T; PtrT is inferred. It suits raw JSON:
//
//	param.Override[ExampleParams](json.RawMessage(`{"name": "n"}`))
//
// To replace one field instead, use the struct's SetExtraFields method.
func Override[T ParamStruct, PtrT InferPtr[T]](v any) T {
	var value T
	PtrT(&value).setMetadata(v)
	return value
}

// SetJSON makes a param struct send rawJSON in place of its fields, which
// are then ignored:
//
//	var params example.ExampleNewParams
//	param.SetJSON([]byte(`{"name": "n", "count": 4}`), &params)
//	res, err := client.Examples.New(ctx, params)
func SetJSON(rawJSON []byte, ptr anyParamStruct) {
	ptr.setMetadata(json.RawMessage(rawJSON))
}

// IsOmitted reports whether v is its type's zero value, which a field
// tagged `json:",omitzero"` leaves out of the request. A value set to null
// is not omitted.
func IsOmitted(v any) bool {
	switch value := v.(type) {
	case nil:
		return false
	case Optional:
		return value.isZero()
	default:
		return reflect.ValueOf(v).IsZero()
	}
}

// IsNull reports whether v was set to the JSON value null, through
// [NullStruct], [Null], [NullMap] or [NullSlice]. An omitted value is not
// null.
func IsNull[T any](v T) bool {
	if nullable, ok := any(v).(ParamNullable); ok {
		return nullable.null()
	}
	kind := reflect.TypeOf(v).Kind()
	return (kind == reflect.Slice || kind == reflect.Map) && sentinel.IsNull(v)
}

// ParamNullable is any param struct or [Opt]: a param that can be null.
type ParamNullable interface {
	null() bool
}

// ParamStruct is any struct sent as request params; their names usually end
// in "Params" or "Param".
type ParamStruct interface {
	Overrides() (any, bool)
	null() bool
	extraFields() map[string]any
}

// anyParamStruct is a pointer to a param struct.
type anyParamStruct interface {
	setMetadata(any)
}

// InferPtr lets the param struct functions infer the pointer to T; it is
// never given explicitly.
type InferPtr[T ParamStruct] interface {
	setMetadata(any)
	*T
}

// APIObject is embedded in each param struct, usually through an
// unexported alias.
type APIObject struct{ metadata }

// APIUnion is embedded in each param union, usually through an unexported
// alias.
type APIUnion struct{ metadata }

// Omit, set as an extra field's value through SetExtraFields, removes that
// field from the request, which can drop a required field.
//
//	params.SetExtraFields(map[string]any{"name": param.Omit})
const Omit forceOmit = -1

// forceOmit is the type of [Omit].
type forceOmit int

// metadata is what a param struct carries besides its fields: nothing, a
// null, an override, or extra fields.
type metadata struct{ any }
type metadataNull struct{}
type metadataExtraFields map[string]any

// Overrides returns the value set with [Override], and whether one was set,
// which tells an override of nil from none.
func (m metadata) Overrides() (any, bool) {
	if _, isExtras := m.any.(metadataExtraFields); isExtras {
		return nil, false
	}
	return m.any, m.any != nil
}

// ExtraFields returns the fields added with SetExtraFields.
func (m metadata) ExtraFields() map[string]any {
	extras, _ := m.any.(metadataExtraFields)
	return extras
}

// SetExtraFields adds fields to the JSON object, replacing any of the same
// key; use it only with trusted input. [Omit] removes a field. It has no
// effect on a struct that declares its own ExtraFields field.
//
//	params.SetExtraFields(map[string]any{"beta": true, "name": param.Omit})
func (m *metadata) SetExtraFields(extraFields map[string]any) {
	m.any = metadataExtraFields(extraFields)
}

// extraFields is [metadata.ExtraFields] under a name no generated field
// takes.
func (m metadata) extraFields() map[string]any { return m.ExtraFields() }

func (m metadata) null() bool {
	switch value := m.any.(type) {
	case metadataNull:
		return true
	case json.RawMessage:
		return string(value) == "null"
	default:
		return false
	}
}

func (m *metadata) setMetadata(override any) {
	if override == nil {
		m.any = metadataNull{}
	} else {
		m.any = override
	}
}
