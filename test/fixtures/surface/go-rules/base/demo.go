package demo

import "example.com/demo/param"

// SealedService has an unexported method, so only this package implements it.
type SealedService interface {
	isSealed()
	Name() string
}

// OpenService can be implemented by anyone.
type OpenService interface {
	Run() error
}

// WasSealed is sealed in this version.
type WasSealed interface {
	isSealed()
	Name() string
}

// WasOpen is open in this version.
type WasOpen interface {
	Name() string
}

// Widget is a response and request struct.
type Widget struct {
	ID    string             `json:"id"`
	Gone  string             `json:"gone"`
	Size  int64              `json:"size"`
	Label param.Opt[string]  `json:"label,omitzero"`
}

// Fetch loads a widget.
func Fetch(ctx string, count int) error { return nil }

// Rename takes one argument.
func Rename(ctx string) error { return nil }

// LimitMax is a constant.
const LimitMax = 10

// Report is a response struct: plain json tags, no wrappers.
type Report struct {
	ID string `json:"id"`
}

// V1Params is a v1 params struct.
type V1Params struct {
	User param.Field[string] `json:"user,required"`
}
