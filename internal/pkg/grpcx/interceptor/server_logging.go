package interceptor

import (
	"context"
	"log/slog"

	"google.golang.org/grpc"
)

func Interceptor(base *slog.Logger) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (resp any, err error) {

		return handler(ctx, req)
	}
}
