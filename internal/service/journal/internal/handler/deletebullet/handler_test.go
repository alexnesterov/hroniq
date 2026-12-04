package deletebullet_test

import (
	"log/slog"
	"testing"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/adapter/postgres"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/deletebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/testutil"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHandle_DeleteOwnBullet(t *testing.T) {
	pool := testutil.GetPool(t)
	testutil.TruncateTables(t, "bullets")

	ctx := t.Context()
	repo := postgres.NewBulletRepository(pool)
	h := deletebullet.Setup(repo, slog.New(slog.DiscardHandler))

	bullet, err := domain.NewBullet(uuid.New(), domain.KindTask, "удалить меня")
	require.NoError(t, err)
	require.NoError(t, repo.Save(ctx, bullet))

	resp, err := h.Handle(ctx, &journalv1.DeleteBulletRequest{
		Id:     bullet.ID.String(),
		UserId: bullet.UserID.String(),
	})

	require.NoError(t, err)
	assert.Equal(t, bullet.ID.String(), resp.GetData().GetId())
	assert.NotNil(t, resp.GetData().GetDeletedAt())

	_, err = repo.Get(ctx, bullet.ID, bullet.UserID)
	assert.ErrorIs(t, err, domain.ErrNotFound)
}
