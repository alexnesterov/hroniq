# Hroniq

**hroniq** — это персональный веб-сервис для ведения ежедневника по методологии Bullet Journal. Проект создан как быстрая и чистая альтернатива перегруженным таск-трекерам, где главная цель — не тратить время на настройку досок, а сразу фиксировать происходящее.

Backend на Go + Postgres, фронтенд на React встраивается в бинарник `gateway`.

Состоит из двух сервисов в одном Go-модуле и [Ory Kratos](https://www.ory.sh/kratos/)
для аккаунтов:

- **gateway** — единственная точка входа для браузера: REST API, раздача SPA,
  проверка сессии Kratos и прокси его публичного API на `/auth/*`. Через gRPC
  общается с `journal`.
- **journal** — домен bullets, хранит и обрабатывает записи; владеет собственной БД.
- **kratos** — регистрация и вход по email + паролю, сессии; своя БД `kratos`.
  Конфигурация — `deployments/kratos/`.

## Запуск

Полный стек в Docker (gateway + journal + kratos + Postgres):

```sh
cp .env.example .env
docker compose up
```

`docker compose` сам подхватывает `compose.override.yaml` поверх `compose.yaml`:
он пробрасывает порты Postgres, `journal` и Kratos на хост, включает локальное
логирование и запускает Kratos с `--dev` (cookie без Secure по `http://localhost`).

Приложение доступно на `http://localhost:8080`,
gRPC `journal` — на `:50052`, публичный API Kratos — на `:4433`, Postgres — на `:5432`.
Дополнительные базы `journal` и `kratos` создаются в том же Postgres при первом
старте на пустом volume; схему Kratos накатывает одноразовый контейнер
`kratos-migrate` перед стартом `kratos`.

Вход — по email и паролю через Kratos. Браузер работает с Kratos только через
`gateway` (`/auth/*`), поэтому cookie сессии живёт на том же origin, что и SPA.
`gateway` на каждый запрос к `/api/*` проверяет сессию вызовом Kratos
`/sessions/whoami`: без сессии — `401`, с сессией ID identity Kratos становится
`user_id` в `journal`.

### Без Docker для самих сервисов

Сервисам нужен Postgres, Kratos и собранный фронтенд — `gateway` отдаёт его из
`web/dist`, поэтому без сборки `go run`/`go build` для него падают. Проще всего
поднять в Docker БД и Kratos, остальное запустить локально:

```sh
cp .env.example .env
docker compose up -d postgres kratos
cd web && npm ci && npm run build && cd ..
go run ./cmd/journal      # gRPC на :50052
go run ./cmd/gateway      # HTTP на :8080
```

`journal` нужно запустить до `gateway`, иначе операции с bullet'ами отвечают 500;
без Kratos любой запрос к `/api/*` отвечает 500 (сессию проверить нечем). Если
одновременно работает docker-контейнер `journal`, он занимает порт 50052 —
остановите его (`docker compose stop journal`) или задайте другой `JOURNAL_PORT`
и направьте на него `gateway` через `GATEWAY_JOURNAL`.

Миграции `journal` применяются автоматически при его старте.

### Продакшн

Продакшн — это `compose.yaml` без override: `caddy`, `gateway`, `journal`, `postgres`,
`kratos-migrate` и `kratos`. Postgres поднимается в этом же стеке, данные лежат в
volume `postgres_data`, порт `5432` на хост не пробрасывается. Значения переменных
подставляются из окружения хоста или серверного `.env` (`${VAR}`).

`POSTGRES_USER` и `POSTGRES_PASSWORD` обязательны и должны совпадать с
пользователем и паролем в `JOURNAL_DSN` и `KRATOS_DSN` (спецсимволы в пароле нужно
URL-encode). Пароль и роль применяются только при первом старте на пустом volume —
их смена в `.env` не меняет уже созданную роль. БД `journal` и `kratos` создаются
init-скриптами только при первом старте на пустом volume.
`docker compose -f compose.yaml down -v` удаляет данные.

Kratos в продакшене запускается без `--dev`, поэтому публичный URL приложения
(`KRATOS_APP_URL`) должен быть на HTTPS — иначе браузер не сохранит Secure-cookie
сессии.

### Observability

Логи собирает отдельный стек в `deployments/observability` (Loki, Alloy, Grafana)
со своим `.env` (в git не попадает). На сервере перед первым запуском создайте его
из `.env.example` и задайте надёжный `GF_SECURITY_ADMIN_PASSWORD` — без него
compose не стартует; пароль применяется только при пустом volume `grafana_data`.
Стек поднимается отдельно от основного: `task obs-up`, логи — `task obs-logs`,
остановка — `task obs-down`.

Loki собирается из `deployments/observability/loki/Dockerfile` — поверх
официального distroless-образа добавляется busybox для healthcheck `/ready`
(Alloy и Grafana стартуют только после `service_healthy`).

Alloy читает `/var/run/docker.sock` и отправляет логи всех контейнеров хоста в Loki
с меткой `service_name` из compose; позиции чтения хранятся в volume `alloy_data`.
Лимиты (Loki 1.0 CPU / 512M, Alloy 0.5 CPU / 256M, Grafana 1.0 CPU / 768M)
рассчитаны на сервер от 2 GiB RAM: в простое стек занимает ~450 MiB, а Grafana на
старте может кратковременно подниматься до ~440 MiB.

Retention Loki — 7 дней. Grafana слушает только `127.0.0.1:3000` и наружу не
публикуется — доступ через SSH-туннель:
`ssh -L 3000:127.0.0.1:3000 <user>@<host>`, затем <http://localhost:3000>.

### Письма

Kratos отправляет письма с кодом восстановления пароля по SMTP. Локально их ловит
Mailpit (сервис в `infra.yaml`): все письма видны на <http://localhost:8025>. В проде —
SMTP транзакционного провайдера (Resend, Postmark, Unisender Go и т.п.) с
подтверждённым доменом (SPF/DKIM): `KRATOS_SMTP_URI=smtps://<user>:<pass>@<host>:465/`
(логин и пароль URL-encoded), отправитель — `KRATOS_SMTP_FROM_ADDRESS`/`_NAME`.
Шаблоны писем на русском — `deployments/kratos/courier-templates/`.

Адреса для восстановления Kratos вычисляет при сохранении identity, поэтому после
правки `identity.schema.json` старые аккаунты нужно пересохранить:
`task kratos-reindex-recovery` (локально, через admin API на `localhost:4434`; пароли и
сессии не меняются).

### Конфигурация

Сервисы на Go — только переменные окружения, файлов конфигурации нет. Дефолты
рассчитаны на запуск на хосте против портов, проброшенных из compose
(`localhost:5432`, `localhost:50052`, `localhost:4433`); в compose их переопределяет
`.env` (см. `.env.example`). Kratos читает `deployments/kratos/kratos.yml`, а URL, DSN и
секреты в `compose.yaml` переопределяются переменными `KRATOS_*`.

| Сервис  | Переменная                   | Дефолт                                                                        |
| ------- | ---------------------------- | ----------------------------------------------------------------------------- |
| gateway | `GATEWAY_ENV`                | `local` (в compose — `${ENVIRONMENT}`)                                        |
|         | `GATEWAY_PORT`               | `8080`                                                                        |
|         | `GATEWAY_JOURNAL`            | `localhost:50052`                                                             |
|         | `GATEWAY_KRATOS_PUBLIC_URL`  | `http://localhost:4433`                                                       |
|         | `GATEWAY_HTTP_READ_TIMEOUT`  | `5s`                                                                          |
|         | `GATEWAY_HTTP_WRITE_TIMEOUT` | `10s`                                                                         |
|         | `GATEWAY_HTTP_IDLE_TIMEOUT`  | `15s`                                                                         |
| journal | `JOURNAL_ENV`                | `local` (в compose — `${ENVIRONMENT}`)                                        |
|         | `JOURNAL_DSN`                | `postgres://postgres:postgres@localhost:5432/journal?sslmode=disable`         |
|         | `JOURNAL_PORT`               | `50052`                                                                       |
| postgres | `POSTGRES_USER`             | обязательна (в `.env.example` — `postgres`); должен совпадать с пользователем в DSN |
|         | `POSTGRES_PASSWORD`          | обязательна (в `.env.example` — `postgres`); должен совпадать с паролем в DSN |
| kratos  | `KRATOS_DSN`                 | обязательна в compose (в `.env.example` — `postgres://postgres:postgres@postgres:5432/kratos?sslmode=disable`) |
|         | `KRATOS_SECRETS_COOKIE`      | обязательна в compose (в `.env.example` — dev-значение, ≥ 16 символов)        |
|         | `KRATOS_SECRETS_CIPHER`      | обязательна в compose (в `.env.example` — dev-значение, ровно 32 символа)     |
|         | `KRATOS_APP_URL`             | `http://localhost:8080` (в `.env.example`)                                    |
|         | `KRATOS_SMTP_URI`            | обязательна в compose (в `.env.example` — `smtp://mailpit:1025/?disable_starttls=true`); в проде — SMTP-провайдер |
|         | `KRATOS_SMTP_FROM_ADDRESS`   | `noreply@hroniq.local`                                                        |
|         | `KRATOS_SMTP_FROM_NAME`      | `Hroniq`                                                                      |

## Разработка

```sh
go build -v ./...                      # сборка
go test -v ./...                       # тесты (deletebullet handler test поднимает Postgres через testcontainers — нужен Docker)
go test -race -v ./...                 # тесты с race detector (гоняются в CI)
go test -run TestName ./internal/...   # один тест
golangci-lint run                      # линтер (в CI не запускается)
```

Frontend (`web/`):

```sh
npm run dev       # dev-сервер vite (проксирует /api и /auth на localhost:8080)
npm run build     # сборка в web/dist
npm run lint      # oxlint
```

Те же операции обёрнуты в [Taskfile](https://taskfile.dev/) (`Taskfile.yml`, список —
`task --list`): `task build`, `task test`, `task test-fast`, `task test-cov` (сквозное
покрытие), `task mock`, `task buf`, `task web`, `task web-lint`, `task up`/`task down`
(`docker compose up -d --build` / `down`), `task prod-up`/`task prod-down`,
`task obs-up`/`task obs-down`.

`task backup` снимает `pg_dump` (custom-формат) БД `journal` и `kratos` через
Postgres из `compose.yaml` в `backups/<YYYY-MM-DD_HHMMSS>/` (каталог в `.gitignore`)
и проверяет дампы `pg_restore --list`. `task restore` (или
`task restore TIMESTAMP=<YYYY-MM-DD_HHMMSS>`) пересоздаёт обе БД из последнего
бэкапа: останавливает запущенные `gateway`/`journal`/`kratos`, делает `dropdb` +
`createdb`, заливает дампы через `pg_restore --no-owner` и поднимает сервисы обратно.
После успешного `task backup` каталоги старше `RETENTION_DAYS` дней (по умолчанию
14; переопределяется `task backup RETENTION_DAYS=30`) удаляются. `task
install-backup-cron` добавляет в crontab текущего пользователя ежедневный запуск
`task backup` в 03:30 (`SCHEDULE="0 4 * * *"` для другого расписания), лог пишется в
`backups/cron.log`; удалить запись — `task uninstall-backup-cron`.

Моки генерируются [mockery](https://vektra.github.io/mockery/) v3 по `.mockery.yml`
в соседний каталог `mocks/`; сейчас мок есть только у `internal/pkg/transactor`
(`internal/pkg/transactor/mocks/mock_transactor.go`). После изменения интерфейса
перегенерировать командой `task mock` (ставит mockery нужной версии в `bin/` и запускает
его). Устаревшие `mock_*.go` после переименования интерфейса mockery не удаляет — их нужно
удалить вручную. В `.mockery.yml` остались пути к несуществующим пакетам
`internal/service/journal/internal/usecase` и `.../port`.

gRPC-контракт `api/proto/journal/v1/journal.proto` описан через [buf](https://buf.build/);
после правки `.proto` — `task buf` (ставит buf и плагины `protoc-gen-go`/`protoc-gen-go-grpc`
в `bin/` и запускает `buf generate`; сгенерированный код в `api/gen/`
коммитится, в CI `buf` не запускается).

Тестами покрыты доменная модель `journal` (`domain`), gRPC-хендлер `deletebullet`
(поднимает Postgres в testcontainers — нужен Docker), health-хендлер `gateway`,
middleware проверки сессии и клиент Kratos (на `httptest`). Остальные хендлеры `journal` и
`gateway`, загрузка конфигурации, gRPC-клиенты и SPA-fallback проверяются вручную через
`docker compose` + `curl`/`grpcurl`.

Для ручных запросов есть [Bruno](https://www.usebruno.com/)-коллекция в
`api/bruno/`: `auth/` — регистрация и вход через Kratos (сохраняют токен сессии в
`sessionToken`), `gateway/` — REST через `gateway` с заголовком `X-Session-Token`,
`journal/` — gRPC напрямую к `journal`; окружения `Local` и `Docker` (учётные
данные — переменные `email`/`password`).

## API

Формат ответа единый: `{"data": ...}` при успехе, `{"data": null, "error":
{"code", "message"}}` при ошибке. Тела запросов и ответов — protojson-сообщения
`journal` как есть (camelCase, enum'ы вида `SIGNIFIER_OPEN`). Ошибки `journal`
маппятся в HTTP-статусы пока только в `DELETE /api/bullets/{id}`; остальные `/api/*`
хендлеры на любую ошибку `journal` отвечают `500`. Подробные контракты — в
[`docs/api-design.md`](docs/api-design.md).

Все `/api/*` требуют сессию Kratos — cookie браузера или заголовок
`X-Session-Token` (API-клиенты); без неё — `401`. `/auth/*` — публичный API Kratos
(self-service flows регистрации/входа/выхода, `sessions/whoami`), проксируется как есть.

```
GET    /health
ANY    /auth/*
POST   /api/bullets
GET    /api/bullets
POST   /api/bullets/{id}/complete
POST   /api/bullets/{id}/migrate
POST   /api/bullets/{id}/cancel
DELETE /api/bullets/{id}
```

Удаление — soft-delete (`deletedAt`). `RestoreBullet` объявлен в proto и вызывается
фронтендом для Undo, но на бэкенде пока не реализован.

## Структура

```text
cmd/gateway                                  — точка входа gateway
cmd/journal                                  — точка входа journal
internal/pkg                                 — общий код: logger, reqmeta (request/user ID), transactor (pgx-транзакции), httpx (middleware), protoenum
internal/service/gateway                     — фасад gateway: Run(ctx, logger)
internal/service/gateway/config              — конфигурация gateway
internal/service/gateway/pkg/respond         — конверт ответа {"data", "error"}
internal/service/gateway/internal            — HTTP-хендлеры, middleware, клиент и прокси Kratos
internal/service/journal                     — фасад journal: Run(ctx, logger)
internal/service/journal/config              — конфигурация journal
internal/service/journal/pkg/journalgrpc     — gRPC-клиент journal (используется gateway)
internal/service/journal/internal            — gRPC-хендлеры, домен bullets, postgres-репозитории
internal/service/journal/migrations          — SQL-миграции journal
api/proto, api/gen                           — gRPC-контракт journal и сгенерированный код
api/bruno                                    — Bruno-коллекция для ручных запросов
deployments/kratos                           — конфиг Ory Kratos и схема identity
deployments/caddy                            — Caddyfile прод-прокси
deployments/observability                    — Loki, Alloy, Grafana (отдельный compose)
docs/api-design.md                           — контракты API, форматы запросов/ответов
web                                          — React-интерфейс (Vite + TypeScript)
compose.yaml                                 — продакшн-стек (включая Postgres)
compose.override.yaml, infra.yaml            — локальная надстройка и Mailpit для неё
```

Реализация каждого сервиса лежит в `internal/service/<name>/internal/...`,
поэтому импортировать её может только код внутри `internal/service/<name>/` —
сервисы не могут обратиться к внутренностям друг друга. Наружу сервис открывает
только `config/` и `pkg/`: `gateway` ходит в `journal` через gRPC-клиент из его
`pkg/`, а в Kratos — по HTTP через свой адаптер `internal/adapter/kratos`.
