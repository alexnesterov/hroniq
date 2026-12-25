package domain_test

import (
	"strings"
	"testing"
	"time"

	"github.com/alexnesterov/hroniq/internal/service/journal/internal/domain"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewBullet(t *testing.T) {
	userID := uuid.New()

	scheduledToday := time.Now()
	scheduledTomorrow := scheduledToday.AddDate(0, 0, 1)

	tests := []struct {
		name          string
		userID        uuid.UUID
		kind          domain.Kind
		scheduledDate *time.Time
		content       string
		wantErr       error
	}{
		{
			name:          "valid task",
			userID:        userID,
			kind:          domain.KindTask,
			content:       "Заголовок",
			scheduledDate: &scheduledToday,
			wantErr:       nil,
		},
		{
			name:          "valid event",
			userID:        userID,
			kind:          domain.KindEvent,
			content:       "Заголовок",
			scheduledDate: &scheduledToday,
			wantErr:       nil,
		},
		{
			name:          "valid note",
			userID:        userID,
			kind:          domain.KindNote,
			content:       "Заголовок",
			scheduledDate: &scheduledToday,
			wantErr:       nil,
		},
		{
			name:          "invalid type",
			userID:        userID,
			kind:          domain.Kind("invalid"),
			content:       "Заголовок",
			scheduledDate: &scheduledToday,
			wantErr:       domain.ErrBulletKindInvalid,
		},
		{
			name:          "required content",
			userID:        userID,
			kind:          domain.KindTask,
			content:       "",
			scheduledDate: &scheduledToday,
			wantErr:       domain.ErrBulletContentRequired,
		},
		{
			name:          "content too long",
			userID:        userID,
			kind:          domain.KindTask,
			content:       strings.Repeat("a", 201),
			scheduledDate: &scheduledTomorrow,
			wantErr:       domain.ErrBulletContentTooLong,
		},
		{
			name:          "user id required",
			userID:        uuid.Nil,
			kind:          domain.KindTask,
			content:       "Заголовок",
			scheduledDate: nil,
			wantErr:       domain.ErrBulletUserIDRequired,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.NewBullet(tt.userID, tt.kind, tt.content, tt.scheduledDate)

			if tt.wantErr != nil {
				require.Error(t, err)
				var validationErr *domain.ValidationError
				assert.ErrorAs(t, err, &validationErr)
				assert.ErrorIs(t, validationErr.Err, tt.wantErr)
				assert.Equal(t, validationErr.Error(), tt.wantErr.Error())
				assert.Nil(t, got)
				return
			}

			require.NoError(t, err)
			require.NotNil(t, got)

			assert.Equal(t, tt.userID, got.UserID)
			assert.Equal(t, tt.kind, got.Kind)
			assert.Equal(t, tt.content, got.Content)
			assert.Equal(t, domain.SignifierOpen, got.Signifier)
			assert.NotEqual(t, uuid.Nil, got.ID)
			assert.Equal(t, got.ScheduledDate, tt.scheduledDate)
			assert.WithinDuration(t, time.Now(), got.CreatedAt, 1*time.Second)
			assert.WithinDuration(t, time.Now(), got.UpdatedAt, 1*time.Second)
		})
	}
}

func TestBullet_Validate(t *testing.T) {
	scheduledToday := time.Now()
	scheduledTomorrow := scheduledToday.AddDate(0, 0, 1)

	tests := []struct {
		name    string
		bullet  domain.Bullet
		wantErr error
	}{
		{
			name: "kind invalid",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "Заголовок",
				Kind:          "invalid",
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletKindInvalid,
		},
		{
			name: "kind empty",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "Заголовок",
				Kind:          "",
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletKindInvalid,
		},
		{
			name: "signifier invalid",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "Заголовок",
				Kind:          domain.KindTask,
				Signifier:     "close",
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletSignifierInvalid,
		},
		{
			name: "signifier empty",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "Заголовок",
				Kind:          domain.KindTask,
				Signifier:     "",
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletSignifierInvalid,
		},
		{
			name: "valid content",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "Заголовок",
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledToday,
			},
			wantErr: nil,
		},
		{
			name: "empty content",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       "",
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletContentRequired,
		},
		{
			name: "content too long",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       strings.Repeat("а", 201),
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledToday,
			},
			wantErr: domain.ErrBulletContentTooLong,
		},
		{
			name: "200 cyrillic chars is valid",
			bullet: domain.Bullet{
				UserID:        uuid.New(),
				Content:       strings.Repeat("ф", 200),
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &scheduledTomorrow,
			},
			wantErr: nil,
		},
		{
			name: "user id required",
			bullet: domain.Bullet{
				UserID:        uuid.Nil,
				Content:       "Заголовок",
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: nil,
			},
			wantErr: domain.ErrBulletUserIDRequired,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := tt.bullet.Validate()

			if tt.wantErr != nil {
				require.Error(t, err)
				var validationErr *domain.ValidationError
				assert.ErrorAs(t, err, &validationErr)
				assert.ErrorIs(t, err, tt.wantErr)
				return
			}

			assert.NoError(t, err)
		})
	}
}

func TestBullet_Complete(t *testing.T) {
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	tomorrow := today.AddDate(0, 0, 1)
	yesterday := today.AddDate(0, 0, -1)

	tests := []struct {
		name    string
		bullet  domain.Bullet
		wantErr error
	}{
		{
			name: "task open today",
			bullet: domain.Bullet{
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &today,
			},
			wantErr: nil,
		},
		{
			name: "task open yesterday",
			bullet: domain.Bullet{
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &yesterday,
			},
			wantErr: nil,
		},
		{
			name: "task open future",
			bullet: domain.Bullet{
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &tomorrow,
			},
			wantErr: domain.ErrBulletScheduledInFuture,
		},
		{
			name: "task open backlog",
			bullet: domain.Bullet{
				Kind:      domain.KindTask,
				Signifier: domain.SignifierOpen,
			},
			wantErr: domain.ErrBulletScheduledInFuture,
		},
		{
			name: "task completed",
			bullet: domain.Bullet{
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierCompleted,
				ScheduledDate: &today,
			},
			wantErr: domain.ErrBulletAlreadyCompleted,
		},
		{
			name: "task canceled",
			bullet: domain.Bullet{
				Kind:          domain.KindTask,
				Signifier:     domain.SignifierCancelled,
				ScheduledDate: &today,
			},
			wantErr: domain.ErrBulletNotOpen,
		},
		{
			name: "event open",
			bullet: domain.Bullet{
				Kind:          domain.KindEvent,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &today,
			},
			wantErr: domain.ErrBulletNotTask,
		},
		{
			name: "note open",
			bullet: domain.Bullet{
				Kind:          domain.KindNote,
				Signifier:     domain.SignifierOpen,
				ScheduledDate: &today,
			},
			wantErr: domain.ErrBulletNotTask,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			initialUpdatedAt := tt.bullet.UpdatedAt
			initialScheduledDate := tt.bullet.ScheduledDate

			err := tt.bullet.Complete()
			if tt.wantErr != nil {
				require.Error(t, err)
				var validationErr *domain.ValidationError
				assert.ErrorAs(t, err, &validationErr)
				assert.ErrorIs(t, err, tt.wantErr)
				return
			}

			assert.NoError(t, err)
			assert.Equal(t, domain.SignifierCompleted, tt.bullet.Signifier)
			assert.Equal(t, initialScheduledDate, tt.bullet.ScheduledDate)
			assert.True(t, tt.bullet.UpdatedAt.After(initialUpdatedAt))
		})
	}
}

func TestBullet_Migrate(t *testing.T) {
	targetDate := time.Now().Add(24 * time.Hour)

	tests := []struct {
		name          string
		bullet        domain.Bullet
		scheduledDate *time.Time
		wantErr       error
	}{
		{
			name: "task open",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindTask,
				Signifier: domain.SignifierOpen,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       nil,
		},
		{
			name: "task open to backlog",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindTask,
				Signifier: domain.SignifierOpen,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: nil,
			wantErr:       nil,
		},
		{
			name: "task open created today",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindTask,
				Signifier: domain.SignifierOpen,
				CreatedAt: time.Now(),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       nil,
		},
		{
			name: "task completed",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindTask,
				Signifier: domain.SignifierCompleted,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       domain.ErrBulletNotOpen,
		},
		{
			name: "task cancelled",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindTask,
				Signifier: domain.SignifierCancelled,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       domain.ErrBulletNotOpen,
		},
		{
			name: "event open",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindEvent,
				Signifier: domain.SignifierOpen,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       nil,
		},
		{
			name: "event canceled",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindEvent,
				Signifier: domain.SignifierCancelled,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       domain.ErrBulletNotOpen,
		},
		{
			name: "note open",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindNote,
				Signifier: domain.SignifierOpen,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       nil,
		},
		{
			name: "note canceled",
			bullet: domain.Bullet{
				ID:        uuid.New(),
				Kind:      domain.KindNote,
				Signifier: domain.SignifierCancelled,
				CreatedAt: time.Now().Add(-24 * time.Hour),
				UpdatedAt: time.Now().Add(-time.Hour),
			},
			scheduledDate: &targetDate,
			wantErr:       domain.ErrBulletNotOpen,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			initial := tc.bullet

			gotErr := tc.bullet.Migrate(tc.scheduledDate)
			if tc.wantErr != nil {
				require.Error(t, gotErr)
				var validationErr *domain.ValidationError
				assert.ErrorAs(t, gotErr, &validationErr)
				assert.ErrorIs(t, validationErr.Err, tc.wantErr)
				return
			}

			require.NoError(t, gotErr)
			assert.Equal(t, tc.scheduledDate, tc.bullet.ScheduledDate)
			assert.True(t, tc.bullet.ScheduledAt.After(initial.UpdatedAt))
			assert.True(t, tc.bullet.UpdatedAt.After(initial.UpdatedAt))
			assert.Equal(t, initial.ID, tc.bullet.ID)
			assert.Equal(t, initial.CreatedAt, tc.bullet.CreatedAt)
			assert.Equal(t, domain.SignifierOpen, tc.bullet.Signifier)
		})
	}
}

func TestBullet_Cancel(t *testing.T) {
	cases := []struct {
		name    string
		bullet  domain.Bullet
		wantErr error
	}{
		{
			name:    "task open",
			bullet:  domain.Bullet{Kind: domain.KindTask, Signifier: domain.SignifierOpen},
			wantErr: nil,
		},
		{
			name:    "event open",
			bullet:  domain.Bullet{Kind: domain.KindEvent, Signifier: domain.SignifierOpen},
			wantErr: nil,
		},
		{
			name:    "note open",
			bullet:  domain.Bullet{Kind: domain.KindNote, Signifier: domain.SignifierOpen},
			wantErr: nil,
		},
		{
			name:    "task cancelled",
			bullet:  domain.Bullet{Kind: domain.KindTask, Signifier: domain.SignifierCancelled},
			wantErr: domain.ErrBulletAlreadyCancelled,
		},
		{
			name:    "task completed",
			bullet:  domain.Bullet{Kind: domain.KindTask, Signifier: domain.SignifierCompleted},
			wantErr: domain.ErrBulletNotOpen,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			initialUpdatedAt := tc.bullet.UpdatedAt

			err := tc.bullet.Cancel()
			if tc.wantErr != nil {
				require.Error(t, err)
				var validationErr *domain.ValidationError
				assert.ErrorAs(t, err, &validationErr)
				assert.ErrorIs(t, err, tc.wantErr)
				return
			}

			require.NoError(t, err)
			assert.Equal(t, domain.SignifierCancelled, tc.bullet.Signifier)
			assert.True(t, tc.bullet.UpdatedAt.After(initialUpdatedAt))
		})
	}
}
