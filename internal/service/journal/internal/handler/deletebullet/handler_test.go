package deletebullet_test

import (
	"log/slog"
	"testing"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/deletebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/testutil"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestHandle_DeleteBullet(t *testing.T) {
	pool := testutil.GetPool(t)
	testutil.TruncateTables(t, "bullets")

	ctx := t.Context()
	repo := deletebullet.NewRepository(pool)
	h := deletebullet.Setup(pool, slog.New(slog.DiscardHandler))

	t.Run("success", func(t *testing.T) {
		b, err := domain.NewBullet(uuid.New(), domain.KindTask, "удалить меня")
		require.NoError(t, err)
		require.NoError(t, repo.Save(ctx, b))

		got, gotErr := h.Handle(ctx, &journalv1.DeleteBulletRequest{
			Id:     b.ID.String(),
			UserId: b.UserID.String(),
		})
		require.NotNil(t, got)
		require.NoError(t, gotErr)

		assert.Equal(t, b.ID.String(), got.GetData().GetId())
		assert.NotNil(t, got.GetData().GetDeletedAt())

		_, err = repo.Get(ctx, b.ID, b.UserID)
		assert.ErrorIs(t, err, domain.ErrNotFound)

		deleted, err := repo.GetDeleted(ctx, b.ID, b.UserID)
		require.NoError(t, err)
		assert.NotNil(t, deleted.DeletedAt)
	})

	t.Run("invalid user id", func(t *testing.T) {
		got, gotErr := h.Handle(ctx, &journalv1.DeleteBulletRequest{
			Id:     uuid.NewString(),
			UserId: "invalid-bullet-id",
		})
		require.Nil(t, got)
		require.Error(t, gotErr)

		gotStatus, gotOk := status.FromError(gotErr)
		require.True(t, gotOk)

		assert.Equal(t, gotStatus.Code(), codes.InvalidArgument)
		assert.Equal(t, gotStatus.Message(), "invalid user id")
	})

	t.Run("invalid bullet id", func(t *testing.T) {
		got, gotErr := h.Handle(ctx, &journalv1.DeleteBulletRequest{
			Id:     "invalid-bullet-id",
			UserId: uuid.NewString(),
		})
		require.Nil(t, got)
		require.Error(t, gotErr)

		gotStatus, gotOk := status.FromError(gotErr)
		require.True(t, gotOk)

		assert.Equal(t, gotStatus.Code(), codes.InvalidArgument)
		assert.Equal(t, gotStatus.Message(), "invalid bullet id")
	})

	t.Run("not found", func(t *testing.T) {
		got, gotErr := h.Handle(ctx, &journalv1.DeleteBulletRequest{
			Id:     uuid.New().String(),
			UserId: uuid.New().String(),
		})
		require.Nil(t, got)
		require.Error(t, gotErr)

		gotStatus, gotOk := status.FromError(gotErr)
		require.True(t, gotOk)
		assert.Equal(t, gotStatus.Code(), codes.NotFound)
		assert.Equal(t, gotStatus.Message(), "bullet not found")
	})
}
