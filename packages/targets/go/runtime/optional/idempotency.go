// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package option

import (
	"crypto/rand"
	"fmt"
	"net/http"

	"stainlex.invalid/runtime/internal/requestconfig"
)

// stainlex:slot idempotency-header

// WithGeneratedIdempotencyKey gives every request other than a GET an
// idempotency key, unless the request already has one. The key is made once
// for the call and is sent again unchanged by each retry. A key the caller sets
// with WithHeader is never replaced.
func WithGeneratedIdempotencyKey() RequestOption {
	return requestconfig.RequestOptionFunc(func(r *requestconfig.RequestConfig) error {
		if r.Request.Method == http.MethodGet || r.Request.Header.Get(idempotencyHeader) != "" {
			return nil
		}
		var id [16]byte
		if _, err := rand.Read(id[:]); err != nil {
			return err
		}
		id[6] = id[6]&0x0f | 0x40
		id[8] = id[8]&0x3f | 0x80
		key := fmt.Sprintf("stainless-go-retry-%x-%x-%x-%x-%x", id[0:4], id[4:6], id[6:8], id[8:10], id[10:])
		r.Request.Header.Set(idempotencyHeader, key)
		return nil
	})
}
