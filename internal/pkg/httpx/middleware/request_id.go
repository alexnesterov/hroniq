package middleware

import (
	"net/http"
	"strings"

	"github.com/alexnesterov/hroniq/internal/pkg/reqid"
	"github.com/google/uuid"
)

func RequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimSpace(r.Header.Get(reqid.HeaderRequestID))
		if parsed, err := uuid.Parse(id); err != nil {
			id = reqid.New()
		} else {
			id = parsed.String()
		}

		w.Header().Set(reqid.HeaderRequestID, id)
		ctx := reqid.WithContext(r.Context(), id)

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
