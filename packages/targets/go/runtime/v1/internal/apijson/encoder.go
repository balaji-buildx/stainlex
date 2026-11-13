package apijson

import (
	"bytes"
	"encoding/json"
	"fmt"
	"reflect"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/tidwall/sjson"

	"stainlex.invalid/runtime/internal/param"
)

// encoders caches one encoderFunc per encoderEntry.
var encoders sync.Map

// EscapeSJSONKey escapes the characters sjson reads as path syntax, so a key is
// set into JSON literally.
var EscapeSJSONKey = strings.NewReplacer("\\", "\\\\", "|", "\\|", "#", "\\#", "@", "\\@", "*", "\\*", ".", "\\.", ":", "\\:", "?", "\\?").Replace

var (
	timeType      = reflect.TypeOf(time.Time{})
	marshalerType = reflect.TypeOf((*json.Marshaler)(nil)).Elem()
	fieldLikeType = reflect.TypeOf((*param.FieldLike)(nil)).Elem()
)

// Marshal encodes a value as JSON. A [param.Field] that is not present is left
// out, and a value that has its own MarshalJSON method is encoded by it.
func Marshal(value interface{}) ([]byte, error) {
	return (&encoder{dateFormat: time.RFC3339}).marshal(value)
}

// MarshalRoot is [Marshal], except that the value's own MarshalJSON method is
// not called: a MarshalJSON method can call it to encode its own receiver.
func MarshalRoot(value interface{}) ([]byte, error) {
	return (&encoder{dateFormat: time.RFC3339, root: true}).marshal(value)
}

// encoder is the state an encoder is built with: the date format the last
// `format` tag chose, and whether the value is the root.
type encoder struct {
	dateFormat string
	root       bool
}

type encoderFunc func(value reflect.Value) ([]byte, error)

// encoderField is one struct field to encode: its tag, its encoder, and its
// index path from the struct.
type encoderField struct {
	tag parsedStructTag
	fn  encoderFunc
	idx []int
}

type encoderEntry struct {
	typ        reflect.Type
	dateFormat string
	root       bool
}

func (e *encoder) marshal(value interface{}) ([]byte, error) {
	reflected := reflect.ValueOf(value)
	if !reflected.IsValid() {
		return nil, nil
	}
	return e.typeEncoder(reflected.Type())(reflected)
}

// typeEncoder returns the encoder of a type, building it once. A recursive type
// meets its own entry while it is being built, and gets a stand-in that waits
// for the finished encoder.
func (e *encoder) typeEncoder(t reflect.Type) encoderFunc {
	entry := encoderEntry{typ: t, dateFormat: e.dateFormat, root: e.root}
	if cached, ok := encoders.Load(entry); ok {
		return cached.(encoderFunc)
	}
	built := make(chan struct{})
	var finished encoderFunc
	standIn := encoderFunc(func(value reflect.Value) ([]byte, error) {
		<-built
		return finished(value)
	})
	if cached, loaded := encoders.LoadOrStore(entry, standIn); loaded {
		return cached.(encoderFunc)
	}
	finished = e.newTypeEncoder(t)
	close(built)
	encoders.Store(entry, finished)
	return finished
}

func (e *encoder) newTypeEncoder(t reflect.Type) encoderFunc {
	if t.ConvertibleTo(timeType) {
		return e.newTimeTypeEncoder()
	}
	if !e.root && t.Implements(marshalerType) {
		return func(value reflect.Value) ([]byte, error) {
			return value.Interface().(json.Marshaler).MarshalJSON()
		}
	}
	if !e.root && reflect.PointerTo(t).Implements(marshalerType) {
		return func(value reflect.Value) ([]byte, error) {
			return value.Addr().Interface().(json.Marshaler).MarshalJSON()
		}
	}
	e.root = false
	switch t.Kind() {
	case reflect.Pointer:
		return e.newPointerEncoder(t)
	case reflect.Struct:
		return e.newStructTypeEncoder(t)
	case reflect.Array, reflect.Slice:
		return e.newArrayTypeEncoder(t)
	case reflect.Map:
		return e.newMapEncoder()
	case reflect.Interface:
		return e.newInterfaceEncoder()
	default:
		return e.newPrimitiveTypeEncoder(t)
	}
}

// newPointerEncoder encodes what a pointer points at; a nil pointer is left out.
func (e *encoder) newPointerEncoder(t reflect.Type) encoderFunc {
	pointee := e.typeEncoder(t.Elem())
	return func(value reflect.Value) ([]byte, error) {
		if !value.IsValid() || value.IsNil() {
			return nil, nil
		}
		return pointee(value.Elem())
	}
}

func (e *encoder) newPrimitiveTypeEncoder(t reflect.Type) encoderFunc {
	switch t.Kind() {
	case reflect.String:
		// encoding/json quotes and escapes the string, HTML characters included.
		return func(value reflect.Value) ([]byte, error) { return json.Marshal(value.Interface()) }
	case reflect.Bool:
		return func(value reflect.Value) ([]byte, error) { return strconv.AppendBool(nil, value.Bool()), nil }
	case reflect.Int, reflect.Int16, reflect.Int32, reflect.Int64:
		return func(value reflect.Value) ([]byte, error) { return strconv.AppendInt(nil, value.Int(), 10), nil }
	case reflect.Uint, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return func(value reflect.Value) ([]byte, error) { return strconv.AppendUint(nil, value.Uint(), 10), nil }
	case reflect.Float32, reflect.Float64:
		bitSize := t.Bits()
		return func(value reflect.Value) ([]byte, error) {
			return strconv.AppendFloat(nil, value.Float(), 'f', -1, bitSize), nil
		}
	default:
		return func(reflect.Value) ([]byte, error) {
			return nil, fmt.Errorf("unknown type received at primitive encoder: %s", t.String())
		}
	}
}

// newArrayTypeEncoder encodes each item in order. An item that encodes to
// nothing is written as null, so the array keeps its length.
func (e *encoder) newArrayTypeEncoder(t reflect.Type) encoderFunc {
	item := e.typeEncoder(t.Elem())
	return func(value reflect.Value) ([]byte, error) {
		encoded := []byte("[]")
		for i := 0; i < value.Len(); i++ {
			element, err := item(value.Index(i))
			if err != nil {
				return nil, err
			}
			if element == nil {
				element = []byte("null")
			}
			if encoded, err = sjson.SetRawBytes(encoded, "-1", element); err != nil {
				return nil, err
			}
		}
		return encoded, nil
	}
}

// structPlan is the encoders of a struct's fields, and of its extra-fields
// map when it has one.
type structPlan struct {
	fields []encoderField
	extras *encoderField
}

func (e *encoder) newStructTypeEncoder(t reflect.Type) encoderFunc {
	if t.Implements(fieldLikeType) {
		return e.newFieldTypeEncoder(t)
	}
	plan := &structPlan{}
	e.planStructFields(t, plan, nil)
	// Fields are written in order of their JSON names, so the output is the
	// same on every run; a stable sort keeps two fields of one name in their
	// declared order, so the later one is set last.
	sort.SliceStable(plan.fields, func(i, j int) bool {
		return plan.fields[i].tag.name < plan.fields[j].tag.name
	})
	return func(value reflect.Value) ([]byte, error) {
		return e.encodeStruct(plan, value)
	}
}

// planStructFields adds the encoders of a struct's fields to plan, through
// embedded structs. Only exported fields with a `json` tag are encoded, unlike
// encoding/json; the extra-fields map counts only at the top level.
func (e *encoder) planStructFields(t reflect.Type, plan *structPlan, parent []int) {
	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)
		// Each field gets its own copy of the path: a shared backing array would
		// let a field three embeddings deep overwrite its sibling's path.
		index := append(append([]int{}, parent...), i)
		if !field.IsExported() {
			continue
		}
		if field.Anonymous {
			e.planStructFields(field.Type, plan, index)
			continue
		}
		tag, ok := parseJSONStructTag(field)
		switch {
		case !ok:
		case tag.extras && len(parent) == 0:
			plan.extras = &encoderField{tag, e.typeEncoder(field.Type.Elem()), index}
		case tag.name != "-":
			plan.fields = append(plan.fields, encoderField{tag, e.formattedEncoder(field), index})
		}
	}
}

// formattedEncoder builds a field's encoder under the date format its `format`
// tag names, and leaves the encoder's own format as it was.
func (e *encoder) formattedEncoder(field reflect.StructField) encoderFunc {
	previous := e.dateFormat
	defer func() { e.dateFormat = previous }()
	if format, ok := parseFormatStructTag(field); ok {
		e.dateFormat = dateLayout(format, previous)
	}
	return e.typeEncoder(field.Type)
}

// dateLayout is the time layout of a `format` tag value; any other value keeps
// fallback.
func dateLayout(format string, fallback string) string {
	switch format {
	case "date-time":
		return time.RFC3339
	case "date":
		return "2006-01-02"
	default:
		return fallback
	}
}

func (e *encoder) encodeStruct(plan *structPlan, value reflect.Value) ([]byte, error) {
	encoded := []byte("{}")
	for _, field := range plan.fields {
		member, err := field.fn(value.FieldByIndex(field.idx))
		if err != nil {
			return nil, err
		}
		if member == nil {
			continue
		}
		if encoded, err = sjson.SetRawBytes(encoded, EscapeSJSONKey(field.tag.name), member); err != nil {
			return nil, err
		}
	}
	if plan.extras == nil {
		return encoded, nil
	}
	return e.encodeMapEntries(encoded, value.FieldByIndex(plan.extras.idx))
}

// newFieldTypeEncoder encodes a [param.Field]: nothing when it is not present,
// null when it is null, else its raw value when set, else its value.
func (e *encoder) newFieldTypeEncoder(t reflect.Type) encoderFunc {
	valueField, _ := t.FieldByName("Value")
	encodeValue := e.typeEncoder(valueField.Type)
	return func(value reflect.Value) ([]byte, error) {
		raw := value.FieldByName("Raw")
		switch {
		case !value.FieldByName("Present").Bool():
			return nil, nil
		case value.FieldByName("Null").Bool():
			return []byte("null"), nil
		case !raw.IsNil():
			return e.typeEncoder(raw.Type())(raw)
		default:
			return encodeValue(value.FieldByName("Value"))
		}
	}
}

func (e *encoder) newTimeTypeEncoder() encoderFunc {
	layout := e.dateFormat
	return func(value reflect.Value) ([]byte, error) {
		formatted := value.Convert(timeType).Interface().(time.Time).Format(layout)
		return []byte(`"` + formatted + `"`), nil
	}
}

// newInterfaceEncoder encodes the value an interface holds, by its dynamic
// type, with a copy of the encoder state as it is now.
func (e *encoder) newInterfaceEncoder() encoderFunc {
	state := *e
	return func(value reflect.Value) ([]byte, error) {
		held := value.Elem()
		if !held.IsValid() {
			return nil, nil
		}
		return state.typeEncoder(held.Type())(held)
	}
}

// mapEntry is one map entry to encode: its key as encoded, and its value.
type mapEntry struct {
	key   []byte
	value reflect.Value
}

// encodeMapEntries sets each entry of a map into a JSON object, which may
// already hold entries, in order of the keys. A string key is used as it is;
// any other key is encoded first. An entry that encodes to nothing is left out.
func (e *encoder) encodeMapEntries(encoded []byte, value reflect.Value) ([]byte, error) {
	encodeKey := e.typeEncoder(value.Type().Key())
	entries := make([]mapEntry, 0, value.Len())
	for iterator := value.MapRange(); iterator.Next(); {
		key := iterator.Key()
		keyBytes := []byte(key.String())
		if key.Kind() != reflect.String {
			var err error
			if keyBytes, err = encodeKey(key); err != nil {
				return nil, err
			}
		}
		entries = append(entries, mapEntry{key: keyBytes, value: iterator.Value()})
	}
	sort.Slice(entries, func(i, j int) bool { return bytes.Compare(entries[i].key, entries[j].key) < 0 })

	encodeValue := e.typeEncoder(value.Type().Elem())
	for _, entry := range entries {
		member, err := encodeValue(entry.value)
		if err != nil {
			return nil, err
		}
		if len(member) == 0 {
			continue
		}
		if encoded, err = sjson.SetRawBytes(encoded, EscapeSJSONKey(string(entry.key)), member); err != nil {
			return nil, err
		}
	}
	return encoded, nil
}

func (e *encoder) newMapEncoder() encoderFunc {
	return func(value reflect.Value) ([]byte, error) {
		return e.encodeMapEntries([]byte("{}"), value)
	}
}
