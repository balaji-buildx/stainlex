package param

// Opt is a v2 optional request field.
type Opt[T any] struct{ Value T }

// Field is a v1 request field.
type Field[T any] struct{ Value T }
