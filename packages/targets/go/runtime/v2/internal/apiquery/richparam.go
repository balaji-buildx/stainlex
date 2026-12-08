package apiquery

import (
	"reflect"

	"stainlex.invalid/runtime/packages/param"
)

// newRichFieldTypeEncoder encodes a [param.Opt]: its value when it holds one,
// the text null when it is null, and nothing when it is omitted.
func (e *encoder) newRichFieldTypeEncoder(t reflect.Type) encoderFunc {
	valueField, _ := t.FieldByName("Value")
	encodeValue := e.typeEncoder(valueField.Type)
	return func(key string, value reflect.Value) ([]Pair, error) {
		option, isOptional := value.Interface().(param.Optional)
		switch {
		case isOptional && option.Valid():
			return encodeValue(key, value.FieldByIndex(valueField.Index))
		case isOptional && param.IsNull(option):
			return []Pair{{key, "null"}}, nil
		default:
			return nil, nil
		}
	}
}
