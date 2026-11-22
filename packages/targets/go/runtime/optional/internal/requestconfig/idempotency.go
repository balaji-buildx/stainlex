// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package requestconfig

import (
	"crypto/rand"
	"fmt"
	"net/http"
)

// stainlex:slot idempotency-header

// setIdempotencyKey gives a request other than a GET an idempotency key, unless
// it already has one. The key is made once, when the request is built, and each
// attempt clones the request, so every retry sends the same key. A key the
// caller sets with an option replaces it.
func setIdempotencyKey(req *http.Request) error {
	if req.Method == http.MethodGet || req.Header.Get(idempotencyHeader) != "" {
		return nil
	}
	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		return err
	}
	id[6] = id[6]&0x0f | 0x40
	id[8] = id[8]&0x3f | 0x80
	req.Header.Set(idempotencyHeader, fmt.Sprintf("stainless-go-retry-%x-%x-%x-%x-%x", id[0:4], id[4:6], id[6:8], id[8:10], id[10:]))
	return nil
}
