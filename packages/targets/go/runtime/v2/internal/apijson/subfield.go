package apijson

import (
	"reflect"

	"stainlex.invalid/runtime/packages/respjson"
)

var (
	fieldType        = reflect.TypeFor[Field]()
	respFieldType    = reflect.TypeFor[respjson.Field]()
	fieldMapType     = reflect.TypeFor[map[string]Field]()
	respFieldMapType = reflect.TypeFor[map[string]respjson.Field]()
)

// metadataField finds a field of the JSON metadata struct of the struct that
// holds the field at index under root. It is the zero Value when there is no
// metadata struct or no such field in it.
func metadataField(root reflect.Value, index []int, name string) reflect.Value {
	owner := root.FieldByIndex(index[:len(index)-1])
	if !owner.IsValid() {
		panic("couldn't find encapsulating struct for field " + name)
	}
	metadata := owner.FieldByName("JSON")
	if !metadata.IsValid() {
		return metadata
	}
	return metadata.FieldByName(name)
}

// setMetadataSubField stores a field's metadata in its struct's JSON field,
// as an apijson Field or a respjson Field, whichever the slot holds.
func setMetadataSubField(root reflect.Value, index []int, name string, meta Field) {
	slot := metadataField(root, index, name)
	if !slot.IsValid() {
		return
	}
	switch slot.Type() {
	case fieldType:
		slot.Set(reflect.ValueOf(meta))
	case respFieldType:
		slot.Set(reflect.ValueOf(meta.toRespField()))
	}
}

// setMetadataExtraFields stores the metadata of the properties a struct does
// not declare, as a map of apijson or of respjson Fields.
func setMetadataExtraFields(root reflect.Value, index []int, name string, metaExtras map[string]Field) {
	slot := metadataField(root, index, name)
	if !slot.IsValid() {
		return
	}
	switch slot.Type() {
	case fieldMapType:
		slot.Set(reflect.ValueOf(metaExtras))
	case respFieldMapType:
		converted := make(map[string]respjson.Field, len(metaExtras))
		for key, meta := range metaExtras {
			converted[key] = meta.toRespField()
		}
		slot.Set(reflect.ValueOf(converted))
	}
}

// toRespField is the field's metadata in the respjson form that response
// structs hold.
func (f Field) toRespField() respjson.Field {
	switch f.status {
	case missing:
		return respjson.Field{}
	case null:
		return respjson.NewField(respjson.Null)
	case invalid:
		return respjson.NewInvalidField(f.raw)
	default:
		return respjson.NewField(f.raw)
	}
}
