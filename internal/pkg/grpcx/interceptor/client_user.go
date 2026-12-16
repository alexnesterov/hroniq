package interceptor

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/google/uuid"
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
	if id := reqmeta.UserID(ctx); id != uuid.Nil {
		ctx = metadata.AppendToOutgoingContext(ctx, reqmeta.HeaderUserID, id.String())
	}
	return invoker(ctx, method, req, reply, cc, opts...)
}
