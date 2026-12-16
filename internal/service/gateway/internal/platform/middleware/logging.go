package middleware

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/google/uuid"
)

func Logging(base *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ctx := r.Context()

			log := base

			requestID := reqmeta.RequestID(ctx)
			if requestID != "" {
				log = log.With(slog.String("request_id", requestID))
			}

			log = log.With(
				slog.String("method", r.Method),
				slog.String("path", r.URL.Path),
			)

			ctx = logger.WithContext(ctx, log)
			next.ServeHTTP(w, r.WithContext(ctx))

			userID := reqmeta.UserID(r.Context())
			if userID != uuid.Nil {
				log = log.With(slog.String("user_id", userID.String()))
			}

			log.Info("request", slog.Duration("took", time.Since(start)))
		})
	}
}
