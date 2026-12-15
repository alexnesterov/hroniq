package interceptor

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/reqid"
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
	if id, ok := reqid.FromContext(ctx); ok {
		ctx = metadata.AppendToOutgoingContext(ctx, reqid.HeaderRequestID, id)
	}
	return invoker(ctx, method, req, reply, cc, opts...)
}
