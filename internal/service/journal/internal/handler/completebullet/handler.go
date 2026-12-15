package completebullet

import (
	"context"
	"errors"

	journalv1 "github.com/alexnesterov/hroniq/api/gen/journal/v1"
	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/userctx"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/platform/server"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type Handler struct {
	uc *Usecase
}

func NewHandler(uc *Usecase) *Handler {
	return &Handler{
		uc: uc,
	}
}

func (h *Handler) Handle(ctx context.Context,
	req *journalv1.CompleteBulletRequest,
) (*journalv1.CompleteBulletResponse, error) {
	log := logger.FromContext(ctx)
	userID := userctx.MustUserIDFromContext(ctx)

	bulletID, err := uuid.Parse(req.GetId())
	if err != nil {
		log.Warn("invalid bullet id", "bullet_id", req.GetId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid bullet id")
	}

	bullet, err := h.uc.Execute(ctx, Input{
		ID:     bulletID,
		UserID: userID,
	})
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			log.Warn("bullet not found", "error", err)
			return nil, status.Error(codes.NotFound, codes.NotFound.String())
		}

		var validationErr *domain.ValidationError
		if errors.As(err, &validationErr) {
			log.Warn("invalid complete bullet request", "error", err)
			return nil, status.Error(codes.InvalidArgument, validationErr.Error())
		}

		log.Error("failed to complete bullet", "error", err)
		return nil, status.Error(codes.Internal, "internal error")
	}

	data, err := server.ToProtoBullet(bullet)
	if err != nil {
		log.Error("failed to convert bullet to proto",
			"bullet_id", bullet.ID,
			"user_id", bullet.UserID,
			"error", err,
		)
		return nil, status.Error(codes.Internal, "internal error")
	}

	return &journalv1.CompleteBulletResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool) *Handler {
	repo := NewRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc)
}
