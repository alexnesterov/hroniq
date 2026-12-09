package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal"
)

func main() {
	log := logger.Setup(logger.Config{
		Env:     logger.EnvLocal,
		Service: "journal",
	})
	slog.SetDefault(log)

	if err := journal.Run(context.Background(), log); err != nil {
		log.Error("failed to run service", "error", err)
		os.Exit(1)
	}
}
