package migratebullet

import (
	"context"
	"errors"
	"time"

	journalv1 "github.com/alexnesterov/hroniq/api/gen/journal/v1"
	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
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
	req *journalv1.MigrateBulletRequest,
) (*journalv1.MigrateBulletResponse, error) {
	log := logger.FromContext(ctx)
	userID := reqmeta.UserID(ctx)

	bulletID, err := uuid.Parse(req.GetId())
	if err != nil {
		log.Warn("invalid bullet id", "bullet_id", req.GetId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid bullet id")
	}

	var scheduledDate *time.Time
	if req.GetScheduledDate() != nil {
		scheduledDate, err = domain.ParseScheduledDate(req.GetScheduledDate().GetValue())
		if err != nil {
			log.Warn("invalid scheduled date", "scheduled_date", req.GetScheduledDate().GetValue(), "error", err)
			return nil, status.Error(codes.InvalidArgument, "invalid scheduled date")
		}
	}

	bullet, err := h.uc.Execute(ctx, Input{
		ID:            bulletID,
		UserID:        userID,
		ScheduledDate: scheduledDate,
	})
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			log.Warn("bullet not found", "error", err)
			return nil, status.Error(codes.NotFound, codes.NotFound.String())
		}

		var validationErr *domain.ValidationError
		if errors.As(err, &validationErr) {
			log.Warn("invalid migrate bullet request", "error", err)
			return nil, status.Error(codes.InvalidArgument, validationErr.Error())
		}

		log.Error("failed to migrate bullet", "error", err)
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

	return &journalv1.MigrateBulletResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool) *Handler {
	repo := NewRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc)
}
