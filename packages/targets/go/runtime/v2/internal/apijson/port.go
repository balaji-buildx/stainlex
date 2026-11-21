package apijson

import (
	"fmt"
	"reflect"
)

// portSources are the values of a struct being ported, and the JSON metadata of
// each, both by JSON name.
type portSources struct {
	values   map[string]reflect.Value
	metadata map[string]reflect.Value
}

// Port copies the fields of one struct into another, matched by JSON name,
// with the JSON metadata of each field and of the struct as a whole.
func Port(from any, to any) error {
	target := reflect.ValueOf(to)
	if target.Kind() != reflect.Ptr || target.IsNil() {
		return fmt.Errorf("destination must be a non-nil pointer")
	}
	target = derefAll(target)
	if target.Kind() != reflect.Struct {
		return fmt.Errorf("destination must be a non-nil pointer to a struct (%v %v)", target.Type(), target.Kind())
	}
	source := derefAll(reflect.ValueOf(from))

	sources := portSources{values: map[string]reflect.Value{}, metadata: map[string]reflect.Value{}}
	sources.collect(source)

	targetMetadata := target.FieldByName("JSON")
	targetType := target.Type()
	for i := 0; i < targetType.NumField(); i++ {
		field := targetType.Field(i)
		tag, ok := parseJSONStructTag(field)
		if !ok || tag.name == "-" {
			continue
		}
		if value, found := sources.values[tag.name]; found {
			delete(sources.values, tag.name)
			assignPorted(target.Field(i), value)
		}
		if metadata, found := sources.metadata[tag.name]; found {
			if slot := targetMetadata.FieldByName(field.Name); slot.IsValid() {
				slot.Set(metadata)
			}
		}
	}
	portWholeMetadata(source.FieldByName("JSON"), targetMetadata)
	return nil
}

// derefAll follows pointers down to the value they finally point at.
func derefAll(value reflect.Value) reflect.Value {
	for value.Kind() == reflect.Ptr {
		value = value.Elem()
	}
	return value
}

// collect records the fields of a struct by JSON name. Embedded structs come
// first, so a field of the struct itself wins over one it embeds.
func (s portSources) collect(value reflect.Value) {
	valueType := value.Type()
	for i := 0; i < valueType.NumField(); i++ {
		if valueType.Field(i).Anonymous {
			s.collect(value.Field(i))
		}
	}
	metadata := value.FieldByName("JSON")
	for i := 0; i < valueType.NumField(); i++ {
		field := valueType.Field(i)
		tag, ok := parseJSONStructTag(field)
		if !ok || tag.name == "-" || tag.name == "" {
			continue
		}
		s.values[tag.name] = value.Field(i)
		if metadata.IsValid() {
			s.metadata[tag.name] = metadata.FieldByName(field.Name)
		}
	}
}

// assignPorted sets one ported field. An interface field takes the value as it
// is; any other field converts a basic value to its own kind.
func assignPorted(target reflect.Value, value reflect.Value) {
	if target.Kind() == reflect.Interface {
		target.Set(value)
		return
	}
	switch value.Kind() {
	case reflect.String:
		target.SetString(value.String())
	case reflect.Bool:
		target.SetBool(value.Bool())
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		target.SetInt(value.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		target.SetUint(value.Uint())
	case reflect.Float32, reflect.Float64:
		target.SetFloat(value.Float())
	default:
		target.Set(value)
	}
}

// portWholeMetadata copies the raw JSON and the extra fields of the source's
// metadata into the target's.
func portWholeMetadata(source reflect.Value, target reflect.Value) {
	if !target.IsValid() {
		return
	}
	if raw := target.FieldByName("raw"); raw.IsValid() {
		rawJSON := source.Interface().(interface{ RawJSON() string }).RawJSON()
		setUnexportedField(raw, rawJSON)
	}
	extras := target.FieldByName("ExtraFields")
	if !extras.IsValid() {
		return
	}
	if sourceExtras := source.FieldByName("ExtraFields"); sourceExtras.IsValid() {
		setUnexportedField(extras, sourceExtras.Interface())
	}
}
