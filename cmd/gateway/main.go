package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway"
)

func main() {
	log := logger.Setup(logger.Config{
		Env:     logger.EnvLocal,
		Service: "gateway",
	})
	slog.SetDefault(log)

	if err := gateway.Run(context.Background(), log); err != nil {
		log.Error("failed to run service", "error", err)
		os.Exit(1)
	}
}
