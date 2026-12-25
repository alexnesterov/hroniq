package domain

import (
	"errors"
	"fmt"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

var ErrBulletContentRequired = errors.New("bullet content is required")
var ErrBulletContentTooLong = errors.New("bullet content is too long")
var ErrBulletKindInvalid = errors.New("bullet kind must be task, event or note")
var ErrBulletSignifierInvalid = errors.New("bullet signifier must be open, completed or cancelled")
var ErrBulletUserIDRequired = errors.New("bullet user id is required")

var ErrBulletNotOpen = errors.New("bullet is not open")
var ErrBulletNotTask = errors.New("bullet is not a task")

var ErrBulletAlreadyCompleted = errors.New("bullet already completed")
var ErrBulletAlreadyCancelled = errors.New("bullet already cancelled")

var ErrBulletScheduledDatePast = errors.New("bullet scheduled date is past")
var ErrBulletScheduledInFuture = errors.New("bullet is scheduled in the future")

const MaxBulletContentLength = 200

type Kind string

const (
	KindTask  Kind = "task"
	KindEvent Kind = "event"
	KindNote  Kind = "note"
)

func (k Kind) Valid() bool {
	switch k {
	case KindTask, KindEvent, KindNote:
		return true
	}
	return false
}

func ParseKind(s string) (Kind, error) {
	k := Kind(s)
	if !k.Valid() {
		return "", fmt.Errorf("invalid kind: %q", s)
	}
	return k, nil
}

type Signifier string

const (
	SignifierOpen      Signifier = "open"
	SignifierCompleted Signifier = "completed"
	SignifierCancelled Signifier = "cancelled"
)

func (s Signifier) Valid() bool {
	switch s {
	case SignifierOpen, SignifierCompleted, SignifierCancelled:
		return true
	}
	return false
}

func ParseScheduledDate(s string) (*time.Time, error) {
	if s == "" {
		return nil, nil
	}
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return nil, fmt.Errorf("invalid scheduled date: %q", s)
	}
	return &t, nil
}

func startOfDay(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

func isPast(d *time.Time) bool {
	if d == nil {
		return false
	}
	return d.Before(startOfDay(time.Now()))
}

type Bullet struct {
	ID            uuid.UUID
	UserID        uuid.UUID
	Kind          Kind
	Signifier     Signifier
	Content       string
	ScheduledDate *time.Time
	ScheduledAt   time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
	DeletedAt     *time.Time
}

func NewBullet(userID uuid.UUID, kind Kind, content string, scheduledDate *time.Time) (*Bullet, error) {
	now := time.Now()

	bullet := &Bullet{
		ID:            uuid.New(),
		Kind:          kind,
		Signifier:     SignifierOpen,
		Content:       content,
		UserID:        userID,
		ScheduledDate: scheduledDate,
		ScheduledAt:   now,
		CreatedAt:     now,
		UpdatedAt:     now,
	}

	if err := bullet.Validate(); err != nil {
		return nil, err
	}

	if isPast(bullet.ScheduledDate) {
		return nil, &ValidationError{Err: ErrBulletScheduledDatePast}
	}

	return bullet, nil
}

func (b *Bullet) Validate() error {
	if !b.Kind.Valid() {
		return &ValidationError{Err: ErrBulletKindInvalid}
	}

	if !b.Signifier.Valid() {
		return &ValidationError{Err: ErrBulletSignifierInvalid}
	}

	if b.Content == "" {
		return &ValidationError{Err: ErrBulletContentRequired}
	}

	if utf8.RuneCountInString(b.Content) > MaxBulletContentLength {
		return &ValidationError{Err: ErrBulletContentTooLong}
	}

	if b.UserID == uuid.Nil {
		return &ValidationError{Err: ErrBulletUserIDRequired}
	}

	return nil
}

func (b *Bullet) Cancel() error {
	if b.Signifier == SignifierCancelled {
		return &ValidationError{Err: ErrBulletAlreadyCancelled}
	}
	if b.Signifier != SignifierOpen {
		return &ValidationError{Err: ErrBulletNotOpen}
	}

	b.Signifier = SignifierCancelled
	b.UpdatedAt = time.Now()

	return nil
}

func (b *Bullet) Complete() error {
	if b.Signifier == SignifierCompleted {
		return &ValidationError{Err: ErrBulletAlreadyCompleted}
	}
	if b.Signifier != SignifierOpen {
		return &ValidationError{Err: ErrBulletNotOpen}
	}

	if b.Kind != KindTask {
		return &ValidationError{Err: ErrBulletNotTask}
	}

	now := time.Now()
	if b.ScheduledDate == nil || b.ScheduledDate.After(startOfDay(now)) {
		return &ValidationError{Err: ErrBulletScheduledInFuture}
	}

	b.Signifier = SignifierCompleted
	b.UpdatedAt = now

	return nil
}

func (b *Bullet) Delete() {
	now := time.Now()
	b.DeletedAt = &now
	b.UpdatedAt = now
}

func (b *Bullet) Migrate(scheduledDate *time.Time) error {
	if b.Signifier != SignifierOpen {
		return &ValidationError{Err: ErrBulletNotOpen}
	}

	if isPast(scheduledDate) {
		return &ValidationError{Err: ErrBulletScheduledDatePast}
	}

	now := time.Now()

	b.ScheduledDate = scheduledDate
	b.ScheduledAt = now
	b.UpdatedAt = now

	return nil
}
