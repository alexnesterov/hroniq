package cancelbullet_test

import (
	"fmt"
	"testing"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/cancelbullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/port/mocks"
	"github.com/google/uuid"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/suite"
)

type CancelBulletUseCaseSuite struct {
	suite.Suite
	bulletRepoMock *mocks.MockBulletRepository
	uc             *cancelbullet.Usecase
}

func TestCancelBulletUseCaseSuite(t *testing.T) {
	suite.Run(t, new(CancelBulletUseCaseSuite))
}

func (s *CancelBulletUseCaseSuite) SetupTest() {
	s.bulletRepoMock = mocks.NewMockBulletRepository(s.T())
	s.uc = cancelbullet.NewUsecase(s.bulletRepoMock)
}

func (s *CancelBulletUseCaseSuite) TestCancelBullet_NotFound() {
	s.bulletRepoMock.EXPECT().
		Get(mock.Anything, mock.AnythingOfType("uuid.UUID"), mock.AnythingOfType("uuid.UUID")).
		Return(nil, domain.ErrNotFound).
		Once()

	got, gotErr := s.uc.Execute(s.T().Context(), cancelbullet.Input{
		ID:     uuid.New(),
		UserID: uuid.New(),
	})
	s.Nil(got)
	s.ErrorIs(gotErr, domain.ErrNotFound)
}

func (s *CancelBulletUseCaseSuite) TestCancelBullet_AlreadyCanceled() {
	s.bulletRepoMock.EXPECT().
		Get(mock.Anything, mock.AnythingOfType("uuid.UUID"), mock.AnythingOfType("uuid.UUID")).
		Return(&domain.Bullet{
			Signifier: domain.SignifierCancelled,
		}, nil).
		Once()

	got, gotErr := s.uc.Execute(s.T().Context(), cancelbullet.Input{
		ID:     uuid.New(),
		UserID: uuid.New(),
	})
	s.NoError(gotErr)
	s.Equal(domain.SignifierCancelled, got.Signifier)
}

func (s *CancelBulletUseCaseSuite) TestCancelBullet_NotOpen() {
	s.bulletRepoMock.EXPECT().
		Get(mock.Anything, mock.AnythingOfType("uuid.UUID"), mock.AnythingOfType("uuid.UUID")).
		Return(&domain.Bullet{
			Signifier: domain.SignifierCompleted,
		}, nil).
		Once()

	got, gotErr := s.uc.Execute(s.T().Context(), cancelbullet.Input{
		ID:     uuid.New(),
		UserID: uuid.New(),
	})
	s.Nil(got)
	s.ErrorIs(gotErr, domain.ErrBulletNotOpen)
}

func (s *CancelBulletUseCaseSuite) TestCancelBullet_SaveError() {
	wantErr := fmt.Errorf("update failed")

	s.bulletRepoMock.EXPECT().
		Get(mock.Anything, mock.AnythingOfType("uuid.UUID"), mock.AnythingOfType("uuid.UUID")).
		Return(&domain.Bullet{
			Signifier: domain.SignifierOpen,
		}, nil).
		Once()

	s.bulletRepoMock.EXPECT().
		Save(mock.Anything, mock.AnythingOfType("*domain.Bullet")).
		Return(wantErr).
		Once()

	got, gotErr := s.uc.Execute(s.T().Context(), cancelbullet.Input{
		ID:     uuid.New(),
		UserID: uuid.New(),
	})
	s.Nil(got)
	s.ErrorIs(gotErr, wantErr)
}

func (s *CancelBulletUseCaseSuite) TestCancelBullet_Success() {
	input := cancelbullet.Input{
		ID:     uuid.New(),
		UserID: uuid.New(),
	}

	s.bulletRepoMock.EXPECT().
		Get(mock.Anything, input.ID, input.UserID).
		Return(&domain.Bullet{
			Signifier: domain.SignifierOpen,
		}, nil).
		Once()

	s.bulletRepoMock.EXPECT().
		Save(mock.Anything, mock.AnythingOfType("*domain.Bullet")).
		Return(nil).
		Once()

	got, gotErr := s.uc.Execute(s.T().Context(), input)
	s.NoError(gotErr)
	s.Equal(domain.SignifierCancelled, got.Signifier)
}
