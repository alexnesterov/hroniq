package cancelbullet

import (
	"context"
	"errors"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/google/uuid"
)

type Input struct {
	ID     uuid.UUID
	UserID uuid.UUID
}

type Usecase struct {
	repo *Repository
}

func NewUsecase(repo *Repository) *Usecase {
	return &Usecase{repo: repo}
}

func (uc *Usecase) Execute(ctx context.Context, in Input) (*domain.Bullet, error) {
	bullet, err := uc.repo.Get(ctx, in.ID, in.UserID)
	if err != nil {
		return nil, err
	}

	err = bullet.Cancel()
	if errors.Is(err, domain.ErrBulletAlreadyCancelled) {
		return bullet, nil
	}
	if err != nil {
		return nil, err
	}

	if err := uc.repo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return bullet, nil
}
