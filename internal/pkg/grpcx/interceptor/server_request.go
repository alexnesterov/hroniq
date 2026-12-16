package interceptor

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
)

func ServerRequestID(ctx context.Context,
	req any,
	info *grpc.UnaryServerInfo,
	handler grpc.UnaryHandler,
) (resp any, err error) {
	var requestID string

	if md, ok := metadata.FromIncomingContext(ctx); ok {
		if values := md.Get(reqmeta.HeaderRequestID); len(values) > 0 && values[0] != "" {
			requestID = values[0]
		}
	}

	if requestID == "" {
		requestID = reqmeta.NewID()
	}

	ctx = reqmeta.NewWithID(ctx, requestID)
	return handler(ctx, req)
}
