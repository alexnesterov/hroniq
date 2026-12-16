package reqmeta

import (
	"context"

	"github.com/google/uuid"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func ClientInterceptor(ctx context.Context,
	method string,
	req,
	reply any,
	cc *grpc.ClientConn,
	invoker grpc.UnaryInvoker,
	opts ...grpc.CallOption,
) error {
	md, ok := metadata.FromOutgoingContext(ctx)
	if !ok {
		md = metadata.New(nil)
	}

	if id := RequestID(ctx); id != "" {
		md.Set(HeaderRequestID, id)
	}
	if uid := UserID(ctx); uid != uuid.Nil {
		md.Set(HeaderUserID, uid.String())
	}

	ctx = metadata.NewOutgoingContext(ctx, md)
	return invoker(ctx, method, req, reply, cc, opts...)
}

func ServerInterceptor(ctx context.Context,
	req any,
	info *grpc.UnaryServerInfo,
	handler grpc.UnaryHandler,
) (resp any, err error) {
	md, ok := metadata.FromIncomingContext(ctx)
	if !ok {
		md = metadata.New(nil)
	}

	requestID := NewID()
	if v := md.Get(HeaderRequestID); len(v) > 0 && v[0] != "" {
		requestID = v[0]
	}
	ctx = NewWithID(ctx, requestID)

	if v := md.Get(HeaderUserID); len(v) > 0 && v[0] != "" {
		uid, err := uuid.Parse(v[0])
		if err != nil {
			return nil, status.Errorf(codes.Unauthenticated, "invalid %s: %v", HeaderUserID, err)
		}
		SetUserID(ctx, uid)
	}

	return handler(ctx, req)
}
