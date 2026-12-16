package interceptor

import (
	"context"
	"log/slog"
	"time"

	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/google/uuid"
	"google.golang.org/grpc"
)

func Logging(base *slog.Logger) grpc.UnaryServerInterceptor {
	return func(ctx context.Context,
		req any,
		info *grpc.UnaryServerInfo,
		handler grpc.UnaryHandler,
	) (resp any, err error) {
		start := time.Now()

		log := base
		requestID := reqmeta.RequestID(ctx)
		if requestID != "" {
			log = log.With(slog.String("request_id", requestID))
		}
		userID := reqmeta.UserID(ctx)
		if userID != uuid.Nil {
			log = log.With(slog.String("user_id", userID.String()))
		}

		log = log.With(
			slog.String("grpc_method", info.FullMethod),
		)

		ctx = logger.WithContext(ctx, log)
		resp, err = handler(ctx, req)

		log.Info("request", slog.Duration("took", time.Since(start)))
		return resp, err
	}
}
