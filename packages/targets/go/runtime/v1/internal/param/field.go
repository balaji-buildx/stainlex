package param

import (
	"fmt"
)

// FieldLike is what marks a [Field] to the encoders, whatever its value type.
type FieldLike interface{ field() }

// Field is one value sent to the API. It keeps three cases apart that a plain
// Go value cannot: a field left out (Present is false), an explicit null (Null),
// and a value, which may be the zero value.
//
// Raw, when it is not nil, is sent in place of Value, so a value of another type
// than T can still be sent.
//
// Build a Field with the helpers of the package root, such as `F()`, `Null()`
// and `Raw()`.
type Field[T any] struct {
	FieldLike
	Value   T
	Null    bool
	Present bool
	Raw     any
}

// String formats the value: through its own String method when it has one,
// and with the %v verb otherwise.
func (f Field[T]) String() string {
	var value any = f.Value
	if stringer, ok := value.(fmt.Stringer); ok {
		return stringer.String()
	}
	return fmt.Sprintf("%v", value)
}
