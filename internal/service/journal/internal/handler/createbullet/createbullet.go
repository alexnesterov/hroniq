package createbullet

import (
	"context"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/port"
	"github.com/google/uuid"
)

type Usecase struct {
	repo port.BulletRepository
}

func NewUsecase(repo port.BulletRepository) *Usecase {
	return &Usecase{repo: repo}
}

type Input struct {
	UserID  uuid.UUID
	Kind    domain.Kind
	Content string
}

func (uc *Usecase) Execute(ctx context.Context, in Input) (*domain.Bullet, error) {
	bullet, err := domain.NewBullet(in.UserID, in.Kind, in.Content)
	if err != nil {
		return nil, err
	}

	if err := uc.repo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return bullet, nil
}
