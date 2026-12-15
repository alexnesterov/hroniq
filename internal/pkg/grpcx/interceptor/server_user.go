package interceptor

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/userid"
	"github.com/google/uuid"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func ServerUserID(ctx context.Context,
	req any,
	info *grpc.UnaryServerInfo,
	handler grpc.UnaryHandler,
) (resp any, err error) {
	md, ok := metadata.FromIncomingContext(ctx)
	if !ok {
		return nil, status.Error(codes.Unauthenticated, "missing metadata")
	}

	values := md.Get(userid.HeaderUserID)
	if len(values) != 1 {
		return nil, status.Error(codes.Unauthenticated, "user id not found")
	}

	userID, parseErr := uuid.Parse(values[0])
	if parseErr != nil {
		return nil, status.Error(codes.InvalidArgument, "invalid user id")
	}
	if userID == uuid.Nil {
		return nil, status.Error(codes.Unauthenticated, "empty user id")
	}

	ctx = userid.WithContext(ctx, userID)
	return handler(ctx, req)
}
