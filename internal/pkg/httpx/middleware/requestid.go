package middleware

import (
	"net/http"

	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/google/uuid"
)

func RequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get(reqmeta.HeaderRequestID)
		if parsed, err := uuid.Parse(id); err != nil {
			id = reqmeta.NewID()
		} else {
			id = parsed.String()
		}

		w.Header().Set(reqmeta.HeaderRequestID, id)
		next.ServeHTTP(w, r.WithContext(reqmeta.New(r.Context(), id)))
	})
}
