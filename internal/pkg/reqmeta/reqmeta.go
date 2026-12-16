package reqmeta

import (
	"context"

	"github.com/google/uuid"
)

const HeaderRequestID = "x-request-id"
const HeaderUserID = "x-user-id"

type ctxKey struct{}

type Meta struct {
	requestID string
	userID    uuid.UUID
}

func NewID() string {
	return uuid.NewString()
}

func NewWithID(ctx context.Context, requestID string) context.Context {
	return context.WithValue(ctx, ctxKey{}, &Meta{requestID: requestID})
}

func New(ctx context.Context) context.Context {
	return NewWithID(ctx, NewID())
}

func RequestID(ctx context.Context) string {
	if m, ok := ctx.Value(ctxKey{}).(*Meta); ok {
		return m.requestID
	}
	return ""
}

func SetUserID(ctx context.Context, userID uuid.UUID) {
	m, ok := ctx.Value(ctxKey{}).(*Meta)
	if !ok {
		panic("reqmeta: SetUserID called without Meta in context")
	}
	m.userID = userID
}

func UserID(ctx context.Context) uuid.UUID {
	if m, ok := ctx.Value(ctxKey{}).(*Meta); ok {
		return m.userID
	}
	return uuid.Nil
}
