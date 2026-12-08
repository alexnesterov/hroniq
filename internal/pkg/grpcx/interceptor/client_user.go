package interceptor

import (
	"context"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/userctx"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
)

func ClientUserID(ctx context.Context,
	method string,
	req,
	reply any,
	cc *grpc.ClientConn,
	invoker grpc.UnaryInvoker,
	opts ...grpc.CallOption,
) error {
	if userID, ok := userctx.UserIDFromContext(ctx); ok {
		ctx = metadata.AppendToOutgoingContext(ctx, HeaderUserID, userID.String())
	}
	return invoker(ctx, method, req, reply, cc, opts...)
}
