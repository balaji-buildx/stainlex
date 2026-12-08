package stainlexsdk

import (
	"io"
	"time"

	"stainlex.invalid/runtime/packages/param"
)

// String sets an optional string param.
func String(s string) param.Opt[string] { return param.NewOpt(s) }

// Int sets an optional integer param.
func Int(i int64) param.Opt[int64] { return param.NewOpt(i) }

// Bool sets an optional boolean param.
func Bool(b bool) param.Opt[bool] { return param.NewOpt(b) }

// Float sets an optional floating-point param.
func Float(f float64) param.Opt[float64] { return param.NewOpt(f) }

// Time sets an optional time param.
func Time(t time.Time) param.Opt[time.Time] { return param.NewOpt(t) }

// Opt sets an optional param of any comparable type.
func Opt[T comparable](v T) param.Opt[T] { return param.NewOpt(v) }

// Ptr returns a pointer to a copy of v.
func Ptr[T any](v T) *T { return &v }

// IntPtr returns a pointer to a copy of v.
func IntPtr(v int64) *int64 { return &v }

// BoolPtr returns a pointer to a copy of v.
func BoolPtr(v bool) *bool { return &v }

// FloatPtr returns a pointer to a copy of v.
func FloatPtr(v float64) *float64 { return &v }

// StringPtr returns a pointer to a copy of v.
func StringPtr(v string) *string { return &v }

// TimePtr returns a pointer to a copy of v.
func TimePtr(v time.Time) *time.Time { return &v }

// File names a reader's content as a file upload, with its file name and MIME
// content type.
func File(rdr io.Reader, filename string, contentType string) file {
	return file{Reader: rdr, name: filename, contentType: contentType}
}

// file is an upload: a reader with the name and content type the multipart
// encoder reads.
type file struct {
	io.Reader
	name        string
	contentType string
}

// Filename is the name given to [File], or else the reader's own Name, such
// as an [os.File]'s.
func (f file) Filename() string {
	if f.name != "" {
		return f.name
	}
	if named, ok := f.Reader.(interface{ Name() string }); ok {
		return named.Name()
	}
	return ""
}

// ContentType is the content type given to [File].
func (f file) ContentType() string { return f.contentType }
