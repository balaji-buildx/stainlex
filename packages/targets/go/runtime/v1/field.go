package stainlexsdk

import (
	"io"

	"stainlex.invalid/runtime/internal/param"
)

// F sets a [param.Field] to a value, which is sent even when it is the zero
// value. The [README] shows how null, zero values and overrides are written.
//
// [README]: https://pkg.go.dev/stainlex.invalid/runtime#readme-request-fields
func F[T any](value T) param.Field[T] {
	return param.Field[T]{Present: true, Value: value}
}

// Null sets a [param.Field] that sends an explicit null.
func Null[T any]() param.Field[T] {
	return param.Field[T]{Present: true, Null: true}
}

// Raw sets a [param.Field] to a value of another type than the field's own,
// sent as it is. A number field can be sent a float this way, for example
// Raw[int](0.5).
func Raw[T any](value any) param.Field[T] {
	return param.Field[T]{Present: true, Raw: value}
}

// Int sets an integer field, which helps with integer constants.
func Int(value int64) param.Field[int64] { return F(value) }

// String sets a string field.
func String(value string) param.Field[string] { return F(value) }

// Float sets a floating-point field.
func Float(value float64) param.Field[float64] { return F(value) }

// Bool sets a boolean field.
func Bool(value bool) param.Field[bool] { return F(value) }

// FileParam sets a file field: the reader's content, sent under the file name
// with the given MIME content type.
func FileParam(reader io.Reader, filename string, contentType string) param.Field[io.Reader] {
	upload := &file{Reader: reader, name: filename, contentType: contentType}
	return F[io.Reader](upload)
}

// file is a reader that also names its file and content type, which the
// multipart encoder reads.
type file struct {
	io.Reader
	name        string
	contentType string
}

func (f *file) ContentType() string { return f.contentType }
func (f *file) Filename() string    { return f.name }
