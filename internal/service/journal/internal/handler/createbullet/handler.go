package createbullet

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	journalv1 "github.com/alexnesterov/hroniq/api/gen/journal/v1"
	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/protoenum"
	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/platform/server"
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
	req *journalv1.CreateBulletRequest,
) (*journalv1.CreateBulletResponse, error) {
	log := logger.FromContext(ctx)
	userID := reqmeta.UserID(ctx)

	kind, err := domain.ParseKind(protoenum.ToCleanString(req.GetKind()))
	if err != nil {
		log.Warn("invalid kind", "kind", req.GetKind(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid kind")
	}

	var scheduledDate *time.Time
	if req.GetScheduledDate() != nil {
		scheduledDate, err = domain.ParseScheduledDate(req.GetScheduledDate().GetValue())
		if err != nil {
			log.Warn("invalid scheduled date", "scheduled_date", req.GetScheduledDate().GetValue(), "error", err)
			return nil, status.Error(codes.InvalidArgument, "invalid scheduled date")
		}
	}

	input := Input{
		UserID:        userID,
		Kind:          kind,
		Content:       req.GetContent(),
		ScheduledDate: scheduledDate,
	}

	bullet, err := h.uc.Execute(ctx, input)
	if err != nil {
		var validationErr *domain.ValidationError
		if errors.As(err, &validationErr) {
			log.Warn("invalid create bullet request", "error", err)
			return nil, status.Error(codes.InvalidArgument, validationErr.Error())
		}

		log.Error("failed to create bullet", "error", err)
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

	return &journalv1.CreateBulletResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool) *Handler {
	repo := NewRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc)
}
