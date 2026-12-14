package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/alexnesterov/hroniq/internal/pkg/transactor"
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type BulletRepository struct {
	pool *pgxpool.Pool
}

func NewBulletRepository(pool *pgxpool.Pool) *BulletRepository {
	return &BulletRepository{pool: pool}
}

func (r *BulletRepository) Get(ctx context.Context, id, userID uuid.UUID) (*domain.Bullet, error) {
	query := `
		SELECT id, kind, signifier, content, user_id, scheduled_date, scheduled_at, created_at, updated_at, deleted_at
		FROM bullets
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
	`

	row := transactor.GetQueryer(ctx, r.pool).QueryRow(ctx, query, id, userID)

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
		&bullet.DeletedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get bullet %s: %w", id, err)
	}

	return bullet, nil
}

func (r *BulletRepository) GetDeleted(ctx context.Context, id, userID uuid.UUID) (*domain.Bullet, error) {
	query := `
		SELECT id, kind, signifier, content, user_id, scheduled_date, scheduled_at, created_at, updated_at, deleted_at
		FROM bullets
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NOT NULL
	`

	row := transactor.GetQueryer(ctx, r.pool).QueryRow(ctx, query, id, userID)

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
		&bullet.DeletedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get deleted bullet %s: %w", id, err)
	}

	return bullet, nil
}

func (r *BulletRepository) Save(ctx context.Context, bullet *domain.Bullet) error {
	query := `
		INSERT INTO bullets (id, kind, signifier, content, user_id, scheduled_date, scheduled_at, created_at, updated_at, deleted_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		ON CONFLICT (id) DO UPDATE
		SET kind = EXCLUDED.kind,
			signifier = EXCLUDED.signifier,
			content = EXCLUDED.content,
			scheduled_date = EXCLUDED.scheduled_date,
			scheduled_at = EXCLUDED.scheduled_at,
			created_at = EXCLUDED.created_at,
			updated_at = EXCLUDED.updated_at,
			deleted_at = EXCLUDED.deleted_at
		WHERE bullets.user_id = EXCLUDED.user_id
	`

	tag, err := transactor.GetQueryer(ctx, r.pool).Exec(ctx, query,
		bullet.ID,
		bullet.Kind,
		bullet.Signifier,
		bullet.Content,
		bullet.UserID,
		bullet.ScheduledDate,
		bullet.ScheduledAt,
		bullet.CreatedAt,
		bullet.UpdatedAt,
		bullet.DeletedAt,
	)
	if err != nil {
		return fmt.Errorf("save bullet %s: %w", bullet.ID, err)
	}

	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}

	return nil
}
