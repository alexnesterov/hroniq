package listbullets

import (
	"context"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/google/uuid"
)

type Usecase struct {
	repo *Repository
}

func NewUsecase(repo *Repository) *Usecase {
	return &Usecase{repo: repo}
}

type Input struct {
	UserID uuid.UUID
}

func (uc *Usecase) Execute(ctx context.Context, in Input) ([]*domain.Bullet, error) {
	bullets, err := uc.repo.List(ctx, in.UserID)
	if err != nil {
		return nil, err
	}

	return bullets, nil
}
