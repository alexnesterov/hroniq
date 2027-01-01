# Hroniq

**Hroniq** — минималистичный цифровой Bullet Journal. Он заменяет перегруженные таск-трекеры: вместо настройки досок вы сразу фиксируете задачи, события и заметки.

Бэкенд написан на Go, данные хранит Postgres; React-фронтенд встраивается в бинарник `gateway`.

В одном Go-модуле живут два сервиса; аккаунты и сессии обеспечивает [Ory Kratos](https://www.ory.sh/kratos/):

- **gateway** — единственная точка входа для браузера: REST API, раздача SPA,
  проверка сессии Kratos и прокси его публичного API на `/auth/*`. С `journal`
  общается по gRPC.
- **journal** — домен bullet'ов: хранит и обрабатывает записи в собственной БД.
- **kratos** — регистрация и вход по email и паролю, сессии; своя БД `kratos`,
  конфигурация — в `deployments/kratos/`.

## Запуск

Полный стек в Docker (gateway + journal + kratos + Postgres):

```sh
cp .env.example .env
docker compose up
```

`docker compose` подхватывает `compose.override.yaml` поверх `compose.yaml`:
он выключает `caddy` (профиль `disabled`), пробрасывает порты Postgres, `journal`
и Kratos на хост (включая admin API Kratos на `:4434`), включает локальное
логирование, запускает Kratos с `--dev` (cookie без Secure по `http://localhost`)
и подключает `infra.yaml` с Mailpit.

Приложение доступно на `http://localhost:8080`,
gRPC `journal` — на `:50052`, публичный API Kratos — на `:4433`, Postgres — на `:5432`.
Init-скрипты создают базы `journal` и `kratos` в том же Postgres при первом старте
на пустом volume; одноразовый контейнер `kratos-migrate` накатывает схему Kratos
перед стартом `kratos`.

Вход — по email и паролю через Kratos. Браузер работает с Kratos только через
`gateway` (`/auth/*`), поэтому cookie сессии живёт на том же origin, что и SPA.
На каждом запросе к `/api/*` `gateway` проверяет сессию запросом к Kratos
`/sessions/whoami`: без сессии — `401`, с сессией ID identity из Kratos уходит в
`journal` как `user_id`.

### Без Docker для самих сервисов

Сервисам нужны Postgres и Kratos, поэтому проще всего поднять их в Docker, а
остальное запустить локально:

```sh
cp .env.example .env
docker compose up -d postgres kratos
cd web && npm ci && npm run build && cd ..
cp -R web/dist/. internal/service/gateway/frontend/dist/
go run ./cmd/journal      # gRPC на :50052
go run ./cmd/gateway      # HTTP на :8080
```

SPA встроена в бинарник `gateway` (`//go:embed dist` в
`internal/service/gateway/frontend`). В git в каталоге встраивания лежит заглушка
`index.html` («No embedded content here»), поэтому `go build ./...` и
`go run ./cmd/gateway` работают и без сборки фронта, но отдают заглушку.
Копирование из `web/dist` заменяет её настоящим SPA; `Dockerfile` делает то же
на стадии `web-builder`.

Копия перезаписывает эту заглушку и добавляет рядом `assets/`, поэтому после
локальных запусков верните каталог в исходное состояние:
`git checkout -- internal/service/gateway/frontend/dist && git clean -fd internal/service/gateway/frontend/dist`.
Без копии `gateway` отдаёт заглушку, но API работает. Для разработки интерфейса
удобнее `task web-dev`: Vite поднимает dev-сервер и проксирует `/api` и `/auth`
на `localhost:8080`.

Запустите `journal` до `gateway`, иначе операции с bullet'ами отвечают 500; без
Kratos любой запрос к `/api/*` отвечает 500 (сессию проверить нечем). Если
одновременно работает контейнер `journal` из Docker, он занимает порт 50052 —
остановите его (`docker compose stop journal`) или задайте другой `JOURNAL_PORT`
и направьте на него `gateway` через `GATEWAY_JOURNAL`.

`journal` применяет миграции автоматически при старте.

### Продакшн

Продакшн — `compose.yaml` без override: `caddy`, `gateway`, `journal`, `postgres`,
`kratos-migrate` и `kratos`. `gateway` и `journal` берутся готовыми образами из
Docker Hub — `alexnesterov/hroniq-gateway:latest` и `alexnesterov/hroniq-journal:latest`
(их публикует CI при push git-тега, см. `.github/workflows/cicd.yml`); локальная
надстройка `compose.override.yaml` при этом собирает их из `Dockerfile`. `task prod-up`
забирает свежие `gateway`/`journal` через `docker compose pull` и поднимает стек.
Postgres входит в этот же стек и хранит данные в
volume `postgres_data`; порт `5432` наружу не публикуется. Compose берёт значения
переменных из окружения хоста или серверного `.env` (`${VAR}`).

`POSTGRES_USER` и `POSTGRES_PASSWORD` обязательны и должны совпадать с
пользователем и паролем в `JOURNAL_DSN` и `KRATOS_DSN` (спецсимволы в пароле нужно
URL-encode). Изменить уже созданную роль через `.env` нельзя: Postgres применяет
`POSTGRES_USER`/`POSTGRES_PASSWORD` и запускает init-скрипты для БД `journal` и
`kratos` только при первом старте на пустом volume.
`docker compose -f compose.yaml down -v` удаляет данные.

В продакшене Kratos работает без `--dev`, поэтому публичный URL приложения
(`KRATOS_APP_URL`) должен быть на HTTPS — иначе браузер не сохранит Secure-cookie
сессии.

Caddy включает HTTP Basic Auth, если заданы `SITE_LOGIN` и `SITE_PASSWORD_HASH`.
Пустые значения выключают проверку пароля. Заполняйте обе переменные или ни одной:
если задана только одна, Caddyfile не загрузится. Хеш пароля генерируется так:

```sh
docker run --rm caddy:2-alpine caddy hash-password --plaintext 'пароль'
```

Строку с `$` вставляйте в `.env` как есть — Compose сохраняет её в значении
переменной без изменений.

### Observability

Логи собирает отдельный стек в `deployments/observability` (Loki, Alloy, Grafana)
со своим `.env`, который не попадает в git. На сервере перед первым запуском
скопируйте `.env.example` в `.env` и задайте надёжный `GF_SECURITY_ADMIN_PASSWORD`:
без него compose не стартует, а сам пароль действует только при пустом volume
`grafana_data`. Стек живёт отдельно от основного: запуск — `task obs-up`, логи —
`task obs-logs`, остановка — `task obs-down`.

`deployments/observability/loki/Dockerfile` собирает образ Loki и добавляет
busybox поверх официального distroless-образа для healthcheck `/ready` (Alloy и
Grafana стартуют только после `service_healthy`).

Alloy читает `/var/run/docker.sock` и отправляет логи всех контейнеров хоста в Loki
с меткой `service_name` из compose; позиции чтения он хранит в volume `alloy_data`.
Лимиты (Loki 1.0 CPU / 512M, Alloy 0.5 CPU / 256M, Grafana 1.0 CPU / 768M)
рассчитаны на сервер от 2 GiB RAM: в простое стек занимает ~450 MiB, а Grafana на
старте может кратковременно подниматься до ~440 MiB.

Loki хранит логи 7 дней. Grafana слушает только `127.0.0.1:3000`, снаружи
недоступна — открывайте через SSH-туннель:
`ssh -L 3000:127.0.0.1:3000 <user>@<host>`, затем <http://localhost:3000>.

### Письма

Kratos отправляет письма с кодом восстановления пароля по SMTP. Локально их
перехватывает Mailpit (сервис в `infra.yaml`): смотрите письма на
<http://localhost:8025>. В проде — SMTP транзакционного провайдера (Resend,
Postmark, Unisender Go и т.п.) с подтверждённым доменом (SPF/DKIM):
`KRATOS_SMTP_URI=smtps://<user>:<pass>@<host>:465/` (логин и пароль URL-encoded),
отправитель — `KRATOS_SMTP_FROM_ADDRESS`/`_NAME`. Шаблоны писем на русском —
`deployments/kratos/courier-templates/`.

Kratos вычисляет адреса для восстановления при сохранении identity, поэтому после
правки `identity.schema.json` пересохраните старые аккаунты командой
`task kratos-reindex-recovery` (локально, через admin API на `localhost:4434`;
пароли и сессии не меняются).

### Конфигурация

Go-сервисы читают только переменные окружения, файлов конфигурации у них нет.
Дефолты рассчитаны на запуск на хосте с портами, проброшенными из compose
(`localhost:5432`, `localhost:50052`, `localhost:4433`); в compose их переопределяет
`.env` (см. `.env.example`). Kratos читает `deployments/kratos/kratos.yml`, а
`compose.yaml` переопределяет URL, DSN и секреты переменными `KRATOS_*`. Caddy
читает `deployments/caddy/Caddyfile`; `compose.yaml` передаёт ему `CADDY_EMAIL`,
`SITE_ADDRESS`, `SITE_LOGIN` и `SITE_PASSWORD_HASH`.

| Сервис  | Переменная                   | Дефолт                                                                        |
| ------- | ---------------------------- | ----------------------------------------------------------------------------- |
| caddy   | `CADDY_EMAIL`                | `your@mail.com` (в `.env.example`); email ACME-аккаунта                       |
|         | `SITE_ADDRESS`               | `localhost` (в `.env.example`); в проде — домен; `http://localhost` отключает TLS |
|         | `SITE_LOGIN`                 | пусто — Basic Auth выключен (в `.env.example` — `admin`)                      |
|         | `SITE_PASSWORD_HASH`         | пусто — Basic Auth выключен; bcrypt-хеш из `caddy hash-password`              |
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
go test -v ./...                       # тесты (тест deletebullet поднимает Postgres через testcontainers — нужен Docker)
go test -race -v ./...                 # тесты с race detector (запускаются в CI)
go test -run TestName ./internal/...   # один тест
golangci-lint run                      # линтер (в CI не запускается)
```

Фронтенд (`web/`):

```sh
npm run dev       # Vite dev-сервер (проксирует /api и /auth на localhost:8080)
npm run build     # сборка в web/dist
npm run lint      # oxlint
```

Фронт собирается как PWA: `vite-plugin-pwa` кладёт в сборку `manifest.webmanifest`
и service worker (с `registerType: 'prompt'`), шрифты лежат в бандле. Отдаёт SPA
`frontend.Handler()` из `internal/service/gateway/frontend`: `assets/*` уходят с
`Cache-Control: immutable`, файлы без хэша в имени — с `no-cache` и ETag, а
неизвестный путь без расширения получает `index.html` (SPA-fallback).

Те же операции собраны в [Taskfile](https://taskfile.dev/) (`Taskfile.yml`, полный
список — `task --list`):

- сборка и проверки: `task` (build + lint + test-fast), `task build`, `task lint`
  (golangci-lint в `bin/`), `task test`, `task test-fast`, `task test-cov` (сквозное
  покрытие), `task test-html`;
- фронтенд: `task web`, `task web-dev`, `task web-lint`;
- контейнеры: `task up`/`task down` (`docker compose up -d --build` / `down`),
  `task logs`, `task prod-up`/`task prod-down`/`task prod-logs`,
  `task obs-up`/`task obs-down`/`task obs-logs`;
- кодогенерация: `task mock`, `task buf`;
- миграции `journal`: `task migrate-create SVC=journal NAME=...`, `task migrate-up`,
  `task migrate-down`, `task migrate-version`, `task migrate-force` (DSN по
  умолчанию — Postgres из `compose.yaml` на `localhost:5432`).

`task backup` снимает `pg_dump` (custom-формат) БД `journal` и `kratos` через
Postgres из `compose.yaml` в `backups/<YYYY-MM-DD_HHMMSS>/` (каталог в `.gitignore`)
и проверяет дампы `pg_restore --list`. `task restore` (или
`task restore TIMESTAMP=<YYYY-MM-DD_HHMMSS>`) пересоздаёт обе БД из последнего
бэкапа: останавливает запущенные `gateway`/`journal`/`kratos`, делает `dropdb` +
`createdb`, заливает дампы через `pg_restore --no-owner` и поднимает сервисы обратно.
`task backup` после успешного прогона удаляет каталоги старше `RETENTION_DAYS`
дней (по умолчанию 14; переопределяется `task backup RETENTION_DAYS=30`).
`task install-backup-cron` добавляет в crontab текущего пользователя ежедневный
запуск `task backup` в 03:30 (`SCHEDULE="0 4 * * *"` для другого расписания) и
пишет лог в `backups/cron.log`; удалить запись — `task uninstall-backup-cron`.

При заданном `S3_BUCKET` `task backup` после проверки дампов загружает их через
`aws` CLI в S3-совместимое хранилище по адресу `S3_ENDPOINT` (регион —
`S3_REGION`) по пути
`s3://<S3_BUCKET>/<S3_PREFIX>/<timestamp>/{journal,kratos}.dump`. `S3_PREFIX`
задаётся в `.env`; пустое значение — корень бакета, локально можно задать
отдельный префикс, например `S3_PREFIX=hroniq-local`. Скрипт берёт ключи бакета
из `S3_ACCESS_KEY_ID` и `S3_SECRET_ACCESS_KEY`; без них AWS CLI идёт по
стандартной цепочке credentials (профиль `default` из `~/.aws/credentials`). Бакет
должен существовать заранее: многие S3-провайдеры не дают создавать его через
CLI/SDK. Если `S3_BUCKET` пуст, бэкап остаётся только локальным.
`task backup-upload [TIMESTAMP=<...>]` загружает в S3 уже существующий локальный
бэкап. После загрузки скрипт удаляет из S3 каталоги бэкапов старше
`RETENTION_DAYS` дней (по умолчанию 14; для `backup-upload` можно задать
`task backup-upload RETENTION_DAYS=30`). Cron подхватывает `.env`, поэтому
загрузка работает и при запуске по расписанию. Чтобы скачать бэкап из S3 для
восстановления, выполните:
`aws --endpoint-url <S3_ENDPOINT> --region <S3_REGION> s3 cp "s3://<bucket>/<prefix>/<timestamp>/" backups/<timestamp>/ --recursive`,
затем `task restore TIMESTAMP=<timestamp>`.

[Mockery](https://vektra.github.io/mockery/) v3 генерирует моки по `.mockery.yml` в
соседний каталог `mocks/`; сейчас мок есть только у `internal/pkg/transactor`
(`internal/pkg/transactor/mocks/mock_transactor.go`). После изменения интерфейса
перегенерируйте мок командой `task mock`: она ставит mockery нужной версии в `bin/`
и запускает его. Устаревшие `mock_*.go` после переименования интерфейса
mockery не удаляет — удалите их вручную. В `.mockery.yml` остались пути к
несуществующим пакетам `internal/service/journal/internal/usecase` и `.../port`.

gRPC-контракт `api/proto/journal/v1/journal.proto` собирается через [buf](https://buf.build/):
после правки `.proto` запускайте команду `task buf` — она ставит buf и плагины
`protoc-gen-go`/`protoc-gen-go-grpc` в `bin/` и запускает `buf generate`.
Сгенерированный код в `api/gen/` коммитится, в CI `buf` не запускается.

Тесты покрывают доменную модель `journal` (`domain`), gRPC-хендлер `deletebullet`,
SPA-хендлер `internal/service/gateway/frontend` (кэш-заголовки, SPA-fallback,
ETag), health-хендлер `gateway`, middleware проверки сессии и клиент Kratos. Без
Docker падает только `deletebullet`: он поднимает Postgres в testcontainers.
Остальные хендлеры `journal` и `gateway`, загрузку конфигурации и gRPC-клиенты
проверяйте вручную через `docker compose` и `curl`/`grpcurl`.

Для ручных запросов есть коллекция [Bruno](https://www.usebruno.com/) в
`api/bruno/`: `auth/` — регистрация и вход через Kratos (сохраняют токен сессии в
`sessionToken`), `gateway/` — REST через `gateway` с заголовком `X-Session-Token`,
`journal/` — gRPC напрямую к `journal`; окружения `Local` и `Docker` (учётные
данные — переменные `email`/`password`).

## API

Формат ответа единый: `{"data": ...}` при успехе,
`{"data": null, "error": {"code", "message"}}` при ошибке. Тела запросов и ответов —
protojson-сообщения `journal` как есть (camelCase, enum'ы вида `SIGNIFIER_OPEN`).
`gateway` переводит ошибки `journal` во всех bullet-эндпоинтах в HTTP-статусы через
`GRPCCodeToHTTPStatus` (`InvalidArgument` → `400`, `NotFound` → `404`, для 5xx —
`http.StatusText`) и маршалит ответы с `EmitUnpopulated: true`: у активных записей
приходит `deletedAt: null`, у записей бэклога — `scheduledDate: null`. Подробные
контракты — в [`docs/api-design.md`](docs/api-design.md).

Все `/api/*` требуют сессию Kratos — cookie браузера или заголовок
`X-Session-Token` (API-клиенты); без неё — `401`. `/auth/*` — публичный API Kratos
(self-service flows регистрации, входа и выхода, `sessions/whoami`); `gateway`
проксирует его как есть.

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

`POST /api/bullets` принимает `scheduledDate`: `"YYYY-MM-DD"` — дата дня или
`null` — бэклог (предстоящее, future log); для «сегодня» дату нужно передать явно.
`POST /api/bullets/{id}/migrate` переносит открытую запись на дату или в бэклог:
тело обязательно, `{"scheduledDate": "YYYY-MM-DD"}` или `{"scheduledDate": null}`;
прошлую дату сервер отклоняет.

Удаление работает как soft-delete (`deletedAt`). `RestoreBullet` объявлен в proto,
но на бэкенде метода ещё нет, поэтому Undo и правка записи закрыты фичефлагом
`VITE_FF_BULLET_EDIT`: в `npm run dev` он включён (через `web/.env.development`),
в прод-сборке выключен.

## Структура

```text
cmd/gateway                                  — точка входа gateway
cmd/journal                                  — точка входа journal
internal/pkg                                 — общий код: logger, reqmeta (request/user ID), transactor (pgx-транзакции), httpx (middleware), protoenum
internal/service/gateway                     — фасад gateway: Run(ctx, logger)
internal/service/gateway/config              — конфигурация gateway
internal/service/gateway/frontend            — SPA, встроенная в бинарник gateway (//go:embed dist)
internal/service/gateway/pkg/respond         — конверт ответа {"data", "error"}
internal/service/gateway/internal/handler    — HTTP-хендлеры: bullet-операции и health
internal/service/gateway/internal/platform   — server (маппинг gRPC→HTTP, protojson), middleware (auth, logging, recovery), kratos (клиент и прокси)
internal/service/journal                     — фасад journal: Run(ctx, logger)
internal/service/journal/config              — конфигурация journal
internal/service/journal/pkg/journalgrpc     — gRPC-клиент journal (используется gateway)
internal/service/journal/internal/handler    — gRPC-хендлеры bullet-операций
internal/service/journal/internal/domain     — домен bullet'ов
internal/service/journal/internal/adapter    — адаптер postgres: pgx-репозитории и миграции
internal/service/journal/internal/platform   — gRPC-сервер, интерсепторы, testutil (testcontainers)
internal/service/journal/migrations          — SQL-миграции journal
api/proto, api/gen                           — gRPC-контракт journal и сгенерированный код
api/bruno                                    — коллекция Bruno для ручных запросов
deployments/kratos                           — конфиг Ory Kratos и схема identity
deployments/caddy                            — Caddyfile прод-прокси
deployments/observability                    — Loki, Alloy, Grafana (отдельный compose)
docs/api-design.md                           — контракты API, форматы запросов/ответов
web                                          — React-интерфейс (Vite + TypeScript, PWA-сборка)
compose.yaml                                 — продакшн-стек (включая Postgres)
compose.override.yaml, infra.yaml            — локальная надстройка и Mailpit для неё
```

Реализация сервиса лежит в `internal/service/<name>/internal/...`, и Go разрешает
импортировать её только коду внутри `internal/service/<name>/`: сервисы не видят
внутренностей друг друга. Наружу сервис отдаёт `config/`, `pkg/` и `frontend/`
(у `gateway`): `gateway` ходит в `journal` через gRPC-клиент из его `pkg/`, а в
Kratos — по HTTP через `internal/service/gateway/internal/platform/kratos`
(`/sessions/whoami` и прокси `/auth/*`).
