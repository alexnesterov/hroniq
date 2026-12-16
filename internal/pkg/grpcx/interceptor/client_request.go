package interceptor

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
)

func ClientRequestID(ctx context.Context,
	method string,
	req,
	reply any,
	cc *grpc.ClientConn,
	invoker grpc.UnaryInvoker,
	opts ...grpc.CallOption,
) error {
	if id := reqmeta.RequestID(ctx); id != "" {
		ctx = metadata.AppendToOutgoingContext(ctx, reqmeta.HeaderRequestID, id)
	}
	return invoker(ctx, method, req, reply, cc, opts...)
}
