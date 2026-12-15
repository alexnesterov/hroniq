package middleware

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/reqid"
	"github.com/alexnesterov/hroniq/internal/pkg/userid"
)

func Logging(base *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ctx := r.Context()

			log := base
			if requestID, ok := reqid.FromContext(ctx); ok {
				log = log.With(slog.String("request_id", requestID))
			}
			if userID, ok := userid.FromContext(ctx); ok {
				log = log.With(slog.String("user_id", userID.String()))
			}

			log = log.With(
				slog.String("method", r.Method),
				slog.String("path", r.URL.Path),
			)

			ctx = logger.WithContext(r.Context(), log)
			next.ServeHTTP(w, r.WithContext(ctx))

			log.Info("http request", slog.Duration("took", time.Since(start)))
		})
	}
}
