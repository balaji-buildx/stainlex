package apiform

import (
	"mime/multipart"
	"reflect"

	"stainlex.invalid/runtime/packages/param"
)

// newRichFieldTypeEncoder writes a [param.Opt]: its value as a primitive when
// it holds one, the text null when it is null, and nothing when it is
// omitted.
func (e *encoder) newRichFieldTypeEncoder(t reflect.Type) encoderFunc {
	valueField, _ := t.FieldByName("Value")
	encodeValue := newPrimitiveTypeEncoder(valueField.Type)
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		option, isOptional := value.Interface().(param.Optional)
		switch {
		case isOptional && option.Valid():
			return encodeValue(key, value.FieldByIndex(valueField.Index), writer)
		case isOptional && param.IsNull(option):
			return writer.WriteField(key, "null")
		default:
			return nil
		}
	}
}
