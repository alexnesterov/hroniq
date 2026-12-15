package deletebullet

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
	req *journalv1.DeleteBulletRequest,
) (*journalv1.DeleteBulletResponse, error) {
	log := logger.FromContext(ctx)
	userID := userctx.MustUserIDFromContext(ctx)

	bulletID, err := uuid.Parse(req.GetId())
	if err != nil {
		log.Warn("invalid bullet id", "bullet_id", req.GetId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid bullet id")
	}

	out, err := h.uc.Execute(ctx, &Input{
		BulletID: bulletID,
		UserID:   userID,
	})
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			log.Warn("bullet not found", "error", err)
			return nil, status.Error(codes.NotFound, "bullet not found")
		}
		log.Error("failed to execute delete bullet usecase", "error", err)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	data, err := server.ToProtoBullet(out.Bullet)
	if err != nil {
		log.Error("failed to convert bullet to proto",
			"bullet_id", out.ID,
			"user_id", out.UserID,
			"error", err,
		)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	return &journalv1.DeleteBulletResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool) *Handler {
	repo := NewRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc)
}
