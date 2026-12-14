package listbullets

import (
	"context"

	"github.com/alexnesterov/hroniq/internal/pkg/transactor"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) List(ctx context.Context, userID uuid.UUID) ([]*domain.Bullet, error) {
	query := `
		SELECT id, kind, signifier, content, user_id, scheduled_date, scheduled_at, created_at, updated_at
		FROM bullets
		WHERE user_id = $1 AND deleted_at IS NULL
	`

	rows, err := transactor.GetQueryer(ctx, r.pool).Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	bullets, err := pgx.CollectRows(rows,
		func(row pgx.CollectableRow) (*domain.Bullet, error) {
			bullet := &domain.Bullet{}
			err := row.Scan(
				&bullet.ID,
				&bullet.Kind,
				&bullet.Signifier,
				&bullet.Content,
				&bullet.UserID,
				&bullet.ScheduledDate,
				&bullet.ScheduledAt,
				&bullet.CreatedAt,
				&bullet.UpdatedAt,
			)
			if err != nil {
				return nil, err
			}
			return bullet, nil
		})

	if err != nil {
		return nil, err
	}

	return bullets, nil
}
