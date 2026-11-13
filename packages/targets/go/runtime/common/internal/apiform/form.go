package apiform

// Marshaler encodes params as a multipart form: the body, then its content
// type with the boundary.
type Marshaler interface {
	MarshalMultipart() ([]byte, string, error)
}
