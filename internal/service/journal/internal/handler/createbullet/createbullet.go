package createbullet

import (
	"context"
	"time"

	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/google/uuid"
)

type Usecase struct {
	repo *Repository
}

func NewUsecase(repo *Repository) *Usecase {
	return &Usecase{repo: repo}
}

type Input struct {
	UserID        uuid.UUID
	Kind          domain.Kind
	Content       string
	ScheduledDate *time.Time
}

func (uc *Usecase) Execute(ctx context.Context, in Input) (*domain.Bullet, error) {
	bullet, err := domain.NewBullet(in.UserID, in.Kind, in.Content, in.ScheduledDate)
	if err != nil {
		return nil, err
	}

	if err := uc.repo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return bullet, nil
}
