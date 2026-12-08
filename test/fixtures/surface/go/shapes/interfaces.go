package demo

import "fmt"

// Open can be implemented by anyone.
type Open interface {
	Run(input string) error
}

// Sealed has an unexported method, so only this package implements it.
type Sealed interface {
	isSealed()
	Name() string
}

// Wrapped is sealed through an embedded interface.
type Wrapped interface {
	Sealed
	fmt.Stringer
}

type Number interface {
	~int | ~float64
}
